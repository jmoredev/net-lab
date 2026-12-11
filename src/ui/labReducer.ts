import {
  addDevice,
  connectCable,
  connectWifi,
  createLab,
  deleteDevice,
  disconnectCable,
  getDevice,
  moveDeviceChecked,
  renameDevice,
  setAddressing,
  setDhcpRange,
  setEthernetEnabled,
  setRouterLanIp,
  setWifiEnabled,
  type AddressingPatch,
  type Lab,
  type Result,
} from '../domain/lab';
import type {
  DeviceKind,
  DeviceNames,
  DomainMessageCode,
  MessageParams,
  Point,
  PortRef,
} from '../domain/types';
import type { NoticeMessageCode } from '../i18n/types';

/** Steps of undo kept in `past`: labs are small, but a classroom machine is not infinite (S81). */
const HISTORY_LIMIT = 100;

/**
 * The failure of a join asked for with no router on the canvas (D50, D51). It is the domain's own
 * row for it — `no-router-yet`, with its Spanish sentence as the internal fallback — raised here
 * because the panel asks the domain only once there is a network to join.
 */
const NO_ROUTER: Extract<Result<Lab>, { ok: false }> = {
  ok: false,
  code: 'no-router-yet',
  error: 'Todavía no hay ningún router en el laboratorio.',
};

/**
 * The block of the panel an action belongs to (D47). A failure caused by an action of the panel
 * is shown in the block of that action and nowhere else, so the student reads the reason right
 * where the button that failed is (D51).
 */
export type PanelBlock =
  | 'type'
  | 'configuration'
  | 'connections'
  | 'address'
  | 'send'
  | 'delete'
  | 'concepts';

/** Why an action of the panel did not change the lab, in the catalogue's own words (D51). */
export interface PanelFailure {
  /** The block that renders it: the section of the action that failed (D51). */
  block: PanelBlock;
  code: DomainMessageCode;
  params?: MessageParams;
}

/**
 * The block each panel action answers in (D51). Only the actions that keep it are listed: an
 * action nobody lists either never fails from the panel or is not a panel action at all.
 */
const PANEL_BLOCK: Partial<Record<string, PanelBlock>> = {
  'rename-device': 'type',
  'set-ethernet': 'connections',
  'join-wifi': 'connections',
  'associate-wifi': 'connections',
  'connect-cable': 'connections',
  'disconnect-cable': 'connections',
  'set-wifi': 'configuration',
  'set-router-ip': 'configuration',
  'set-dhcp-range': 'configuration',
  'set-addressing': 'address',
  'delete-device': 'delete',
};

export interface LabState {
  lab: Lab;
  /** The labs this document has been, newest at the end: what `undo` walks back (S81). */
  past: Lab[];
  /** The labs an undone edit left behind, oldest at the front: what `redo` walks forward. */
  future: Lab[];
  selectedId: string | null;
  /** Cable picked on the canvas, shown with its delete badge (S33). */
  selectedLinkId: string | null;
  hoveredId: string | null;
  /** Last user-facing failure, in the exact wording of the specification. */
  message: string | null;
  /**
   * The same failure as a code, so the banner can be rendered in either language. From D127 on it
   * also carries the one notice of the load, which is not a failure but is said in the same banner
   * of the canvas (`NoticeMessageCode`).
   */
  messageCode: DomainMessageCode | NoticeMessageCode | null;
  messageParams?: MessageParams;
  /**
   * The last failure raised by an action of the panel, which the panel renders in the block of
   * that action instead of the top banner (D51). `null` while there is nothing to say.
   */
  panelFailure: PanelFailure | null;
}

/**
 * Every action carries where it came from: an action of the panel keeps its failure inside the
 * panel (D51), and everything else — the canvas, the header, the dialogs — keeps using the
 * banner it has always used.
 */
export type LabAction = (
  | {
      type: 'add-device';
      kind: DeviceKind;
      position: Point;
      /** The names of the language on screen, so the device is born with them (D44). */
      names?: DeviceNames;
    }
  | { type: 'move-device'; id: string; position: Point }
  | { type: 'rename-device'; id: string; name: string }
  | { type: 'delete-device'; id: string }
  | { type: 'connect-cable'; a: PortRef; b: PortRef }
  | { type: 'disconnect-cable'; linkId: string }
  | { type: 'set-ethernet'; id: string; enabled: boolean }
  | { type: 'set-wifi'; id: string; enabled: boolean }
  | { type: 'associate-wifi'; id: string; associated: boolean }
  /** D50: turn the radio on if it was off and join the network, as one single edit (S81). */
  | { type: 'join-wifi'; id: string }
  | { type: 'set-addressing'; id: string; patch: AddressingPatch }
  | { type: 'set-router-ip'; ip: string }
  | { type: 'set-dhcp-range'; start: number; end: number }
  | { type: 'select'; id: string | null }
  | { type: 'select-link'; linkId: string | null }
  | { type: 'hover'; id: string | null }
  | { type: 'dismiss-message' }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'load'; lab: Lab }
  | { type: 'reset' }
) & { origin?: 'panel' };

export function initialLabState(): LabState {
  return {
    lab: createLab(),
    past: [],
    future: [],
    selectedId: null,
    selectedLinkId: null,
    hoveredId: null,
    message: null,
    messageCode: null,
    panelFailure: null,
  };
}

/**
 * A state that only carries a lab, with no history: used by the example lab, the stored lab
 * and the lab of a level or a case (S24, S31). Opening a document is not an edit (S81).
 */
export function labStateWith(lab: Lab): LabState {
  return {
    lab,
    past: [],
    future: [],
    selectedId: null,
    selectedLinkId: null,
    hoveredId: null,
    message: null,
    messageCode: null,
    panelFailure: null,
  };
}

export function labReducer(state: LabState, action: LabAction): LabState {
  switch (action.type) {
    case 'add-device': {
      const result = addDevice(state.lab, action.kind, action.position, action.names);
      if (!result.ok) return failed(state, result, action);
      const devices = result.value.devices;
      return {
        ...edited(state, result.value),
        selectedId: devices[devices.length - 1].id,
      };
    }
    case 'move-device': {
      // D121: a device with a cable may not walk to a room that would leave that cable without a
      // way through the wall. The refusal is the one of D120, with the name of the room the
      // interface writes, and it leaves the lab exactly where it was: no move, no step of history
      // (S81).
      const result = moveDeviceChecked(state.lab, action.id, action.position);
      if (!result.ok) return failed(state, result, action);
      // A move of a device that is gone changes nothing: there is no step to undo (S81).
      if (result.value === state.lab) return state;
      // A move that went through is an edit like any other, so it clears the failure of the one
      // that did not: the banner never outlives the obstacle it described.
      return edited(state, result.value);
    }
    case 'rename-device':
      return apply(state, renameDevice(state.lab, action.id, action.name), action);
    case 'delete-device': {
      const result = deleteDevice(state.lab, action.id);
      if (!result.ok) return failed(state, result, action);
      return {
        ...edited(state, result.value),
        selectedId: state.selectedId === action.id ? null : state.selectedId,
        selectedLinkId: linkStillExists(result.value, state.selectedLinkId),
      };
    }
    case 'connect-cable':
      return apply(state, connectCable(state.lab, action.a, action.b), action);
    case 'disconnect-cable': {
      const next = apply(state, disconnectCable(state.lab, action.linkId), action);
      // The cable may be gone: the selection goes with it (S33).
      return { ...next, selectedLinkId: linkStillExists(next.lab, next.selectedLinkId) };
    }
    case 'set-ethernet':
      return apply(state, setEthernetEnabled(state.lab, action.id, action.enabled), action);
    case 'set-wifi':
      return apply(state, setWifiEnabled(state.lab, action.id, action.enabled), action);
    case 'associate-wifi':
      return apply(state, connectWifi(state.lab, action.id, action.associated), action);
    case 'join-wifi': {
      // D51: without a router there is no network to join, and the panel says exactly that,
      // with the row the domain already has for it (`no-router-yet`, the same words).
      if (state.lab.router === null) return failed(state, NO_ROUTER, action);
      // D50: the radio and the join are a single edit of the history (S81), so a student who
      // connects a device with its radio off gets one step back, not two. The join is computed
      // on the lab with the radio already on: if it fails, nothing of the pair was written.
      const device = getDevice(state.lab, action.id);
      const radio = device?.wifiEnabled === true ? null : setWifiEnabled(state.lab, action.id, true);
      if (radio !== null && !radio.ok) return failed(state, radio, action);
      const powered = radio === null ? state.lab : radio.value;
      return apply(state, connectWifi(powered, action.id, true), action);
    }
    case 'set-addressing':
      return apply(state, setAddressing(state.lab, action.id, action.patch), action);
    case 'set-router-ip':
      return apply(state, setRouterLanIp(state.lab, action.ip), action);
    case 'set-dhcp-range':
      return apply(state, setDhcpRange(state.lab, action.start, action.end), action);
    case 'select':
      // A failure belongs to the device whose panel raised it (D51).
      return { ...state, selectedId: action.id, panelFailure: null };
    case 'select-link':
      return { ...state, selectedLinkId: action.linkId };
    case 'hover':
      return { ...state, hoveredId: action.id };
    case 'dismiss-message':
      return { ...state, message: null, messageCode: null };
    case 'undo': {
      const previous = state.past[state.past.length - 1];
      // An empty stack is a no-op, with no message: the button is already disabled and a
      // shortcut that arrives too early is simply ignored (S81).
      if (previous === undefined) return state;
      return {
        ...restore(state, previous),
        past: state.past.slice(0, -1),
        future: [state.lab, ...state.future],
      };
    }
    case 'redo': {
      const next = state.future[0];
      if (next === undefined) return state;
      return {
        ...restore(state, next),
        past: [...state.past, state.lab].slice(-HISTORY_LIMIT),
        future: state.future.slice(1),
      };
    }
    case 'load':
      return labStateWith(action.lab);
    case 'reset':
      return initialLabState();
    default:
      return state;
  }
}

function apply(state: LabState, result: Result<Lab>, action: LabAction): LabState {
  return result.ok ? edited(state, result.value) : failed(state, result, action);
}

/** A lab that changed under its own rules, so the failure of the previous action goes away. */
function edited(state: LabState, lab: Lab): LabState {
  return { ...withHistory(state, lab), message: null, messageCode: null, panelFailure: null };
}

/**
 * The one place that records a step (S81): the lab on screen becomes the newest entry of
 * `past`, capped at `HISTORY_LIMIT`, and whatever had been undone is no longer ahead.
 * Called only by an edit that succeeded; a failed one changed nothing, so it has no step.
 */
function withHistory(state: LabState, lab: Lab): LabState {
  return { ...state, lab, past: [...state.past, state.lab].slice(-HISTORY_LIMIT), future: [] };
}

/**
 * A lab brought back by `undo` or `redo`. The selections survive only while the device and the
 * cable they name are still part of it (S81), and the message banner is left exactly as the
 * incoming state had it: undoing an edit is not a failure and does not clear one either.
 */
function restore(state: LabState, lab: Lab): LabState {
  return {
    ...state,
    lab,
    selectedId:
      state.selectedId !== null && lab.devices.some((device) => device.id === state.selectedId)
        ? state.selectedId
        : null,
    selectedLinkId: linkStillExists(lab, state.selectedLinkId),
  };
}

/**
 * A failure travels twice: as the domain's Spanish text and as a code for the catalogue. An
 * action of the panel keeps it inside the panel, in the block of that action (D51); anything
 * else answers in the banner of the top of the screen, as it always did.
 */
function failed(
  state: LabState,
  result: Extract<Result<Lab>, { ok: false }>,
  action?: LabAction,
): LabState {
  const block = action?.origin === 'panel' ? PANEL_BLOCK[action.type] : undefined;
  if (block !== undefined) {
    return {
      ...state,
      panelFailure: { block, ...(result.params === undefined ? {} : { params: result.params }), code: result.code },
    };
  }
  return { ...state, message: result.error, messageCode: result.code, messageParams: result.params };
}

/** Keeps a cable selection only while that cable is still part of the lab. */
function linkStillExists(lab: Lab, linkId: string | null): string | null {
  if (linkId === null) return null;
  return lab.links.some((link) => link.id === linkId) ? linkId : null;
}
