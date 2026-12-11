import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type DragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { DeviceStatus } from '../../domain/diagnostics';
import {
  WIFI_RANGE,
  reachAlong,
  repeaterUplink,
  wifiEmitters,
  type WifiBand,
  type WifiEmitter,
} from '../../domain/coverage';
import { cableWaypoints } from '../../domain/cableRoute';
import { getDevice, portIsFree, type Lab, type Link } from '../../domain/lab';
import {
  CAPABILITIES,
  type Device,
  type DeviceKind,
  type Point,
  type PortRef,
  type Wall,
  type WallSocket,
} from '../../domain/types';
import { deviceNames } from '../../i18n';
import { useI18n } from '../../i18n/LanguageProvider';
import type { Lang, MessageParams, UiKey } from '../../i18n/types';
import { ROUND_TRIP_MS, pointAlong, roundTripProgress, routePolyline, routeSegments, type Travel } from '../animation';
import {
  MIN_ZOOM,
  canvasSizeAt,
  clientToCanvas,
  fitPercent,
  nextZoomStep,
  previousZoomStep,
  roomOfViewport,
  type ScreenSize,
} from '../canvasZoom';
import { deviceLabel, portLabel } from '../format';
import {
  CANVAS,
  DEVICE_CAPTION_FONT,
  DEVICE_SIZE,
  PORT_HIT_RADIUS,
  PORT_LABEL_FONT,
  PORT_RADIUS,
  SOCKET_PLATE,
  STATUS_TAG_FONT,
  WIFI_LABEL_FONT,
  cableLegs,
  cableRoute,
  clampPosition,
  findPortAt,
  hiddenStretchOf,
  middleOfRoute,
  portAnchorFor,
  portAnchors,
  renderPosition,
  routePath,
  wifiLabel,
  type HiddenStretch,
  type PortAnchor,
  type PortSide,
} from '../geometry';
import type { LabAction, LabState } from '../labReducer';
import type { FloorPlan } from '../floorPlans';
import { PALETTE_KINDS, PALETTE_MIME } from '../palette';
import { DeviceGlyph } from './DeviceGlyph';
import { FloorPlanLayer, WallsLayer } from './FloorPlanLayer';

const GLYPH_SIZE = 40;
const PACKET_RADIUS = 7;
/**
 * Room between the box and the caption under it (S17, D59). The caption is 22 units tall and the
 * rows of the grid are 144 units apart with an 88-unit box, so the caption, the status tag and
 * the box of the next row have 56 units to share. 28 keeps the top of the caption (name and IP)
 * clear of the LAN sockets of the router, whose 8-unit dots hang below the bottom edge; 20 more
 * puts the tag right under it and still leaves it clear of the box of the row below (only the
 * top socket of a router placed right underneath grazes its baseline).
 */
const CAPTION_GAP = 28;
const STATUS_TAG_GAP = 20;
const SELECTION_INSET = 5;
/** The hover summary and the floating label of a port share these numbers (S29, D59). */
const TOOLTIP_LINE_HEIGHT = 20;
const TOOLTIP_PADDING = 10;
const TOOLTIP_CHAR_WIDTH = 8.6;
/** Height of the one-line floating label of a port (D59). */
const PORT_TOOLTIP_HEIGHT = 28;
/** The ring that highlights a port while the pointer is over it or it has the focus (D59). */
const PORT_RING_GAP = 5;
const DELETE_BADGE_RADIUS = 9;
/** Dash pattern of the fictitious wireless leg (S23): there is no cable to draw. */
const WIFI_DASH = '7 6';
/**
 * Dash pattern of the leg a cable spends inside the wall (D123). It is the same pattern the CSS of
 * `.cable--hidden` uses, so the cable and the route of the packet tell the same story.
 */
const HIDDEN_DASH = '8 7';
/**
 * The wall plate of a socket (D123, S133): a big orange plate on the wall with the icon of the
 * connector on it — the hole of the jack, its notch and the four contacts. It is drawn to be
 * recognised at the smallest zoom of the canvas (D96) and never to be pressed: the cable is the
 * only thing the student picks on the wall.
 */
const SOCKET_HOLE_PATH =
  'M -6 4.5 L -6 -1.5 L -2.2 -1.5 L -1.4 -4.5 L 1.4 -4.5 L 2.2 -1.5 L 6 -1.5 L 6 4.5 Z';
/** The four contacts of the jack, at the bottom of the hole. */
const SOCKET_CONTACTS = [-3.6, -1.2, 1.2, 3.6];
const TRASH_SELECTOR = '[data-drop="trash"]';

export interface LabCanvasProps {
  state: LabState;
  statuses: Record<string, DeviceStatus>;
  dispatch: Dispatch<LabAction>;
  /** Packet on its way, owned by App and never part of the lab state (S23). */
  travel: Travel | null;
  /** True while an animation runs: the lab cannot be edited (S23). */
  busy: boolean;
  onTravelEnd: () => void;
  /** Device being dragged, so the palette can show itself as a drop zone (S11). */
  onDeviceDragChange: (id: string | null) => void;
  /**
   * D84: the devices of a project level, which the student configures but does not move. The app
   * derives the list from the active level (`lockedDeviceIds`) and hands it over here; it is
   * never part of the lab, so nothing of the saved state changes.
   */
  lockedIds: readonly string[];
  /** D85: the decorative plan of the level, if its house has one. Nothing at all without it. */
  floorPlan?: FloorPlan;
  /**
   * D100: it moves whenever a different lab is put on screen — a level, the example, an
   * import, an emptied lab — and the canvas then goes back to «Ajustar». Undo and redo walk the
   * history of the same lab and never touch it, so they do not reset the scale.
   */
  resetZoomKey: number;
}

/** A press that moves the plan while the hand is on (S116, D98). */
interface PanStart {
  x: number;
  y: number;
  scrollLeft: number;
  scrollTop: number;
}

interface Tooltip {
  x: number;
  y: number;
  width: number;
  height: number;
  lines: { text: string; tone: 'plain' | 'online' | 'offline' }[];
}

/** Marker of the round trip: where the packet is and which way it is going (S23). */
interface Marker {
  point: Point;
  returning: boolean;
}

/** The helpers below only ever render interface strings, never a domain message. */
type Translate = (key: UiKey, params?: MessageParams) => string;

export function LabCanvas({
  state,
  statuses,
  dispatch,
  travel,
  busy,
  onTravelEnd,
  onDeviceDragChange,
  lockedIds,
  floorPlan,
  resetZoomKey,
}: LabCanvasProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ id: string; offset: Point } | null>(null);
  const cableDragRef = useRef<{ from: PortRef; anchor: Point } | null>(null);
  const panRef = useRef<PanStart | null>(null);
  // The click a browser sends after a pan cut short by the hand going off still belongs to that
  // drag (D98): it is swallowed once, and any new press clears the debt.
  const swallowClickRef = useRef(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  /**
   * The cable being dragged out of a port (S13), as the polyline the canvas draws for it: the
   * anchor of the port it started at, then the pointer — or, when the pointer is over a port of
   * a room the cable can reach through the wall, the sockets of both rooms (D123) — and which
   * stretch of that polyline is the hidden one (S132).
   */
  const [cableDrag, setCableDrag] = useState<{ points: Point[]; stretch: HiddenStretch } | null>(null);
  /** Port under the pointer or holding the focus: it is ringed and named (D59). */
  const [portHover, setPortHover] = useState<PortRef | null>(null);
  const [marker, setMarker] = useState<Marker | null>(null);
  /**
   * D96: the scale of the plan in percent, and whether it follows the room it has («Ajustar»).
   * It is not part of the lab, it is never stored, and only a new lab sends it back to «Ajustar»
   * (D100). At 100 % one unit of the canvas is one CSS pixel.
   */
  const [zoom, setZoom] = useState({ percent: MIN_ZOOM, fit: true });
  /** D98: the hand is on, so a drag anywhere on the plan scrolls it and nothing else. */
  const [hand, setHand] = useState(false);
  /**
   * D98 in one place: with the hand on, the plan only scrolls.
   *
   * A press, a click or a button on the plan then provokes nothing of the lab — no device is
   * picked up, no cable starts, nothing is selected and nothing is deleted — because that press
   * belongs to the drag that moves the plan. `editingPaused` is the form for a handler that also
   * waits for the animation of S23 to end; `handIsOn` is the one for the handlers where only the
   * hand decides, like a cable that lets a press bubble up to the plan. Each handler keeps its own
   * order of `stopPropagation` and return, which is what lets a press starting on a cable pan too.
   *
   * Deliberate exceptions, each an explicit action of the student and not a drag on the plan, so
   * they keep working with the hand on:
   *   - the keyboard still picks a cable (`onKeyDown` of `.cable__hit`);
   *   - a device can still be dropped from the palette (`handleDrop`, A2);
   *   - Supr still deletes the selected cable (the `keydown` effect above, A3);
   *   - pointing still names a device and rings a port (`onPointerEnter`/`onPointerLeave`, A4);
   *   - the pan still ends on release (`releasePlan`), which is the very drag the hand is for.
   */
  const editingPaused = busy || hand;
  /** D98: the hand alone, wherever the animation has nothing to say (see `editingPaused`). */
  const handIsOn = hand;
  const [panning, setPanning] = useState(false);
  /** D98: there is something to move only while the scaled plan does not fit in the zone. */
  const [overflows, setOverflows] = useState(false);
  const { t, lang } = useI18n();
  const { lab } = state;
  // D101: the walls of the plan, absent in every lab that has none.
  const walls = lab.walls ?? [];
  const isEmpty = lab.devices.every((device) => device.kind === 'internet');

  // The route the marker follows, split per medium: cable legs are solid, wireless dotted.
  const routeLegs = useMemo(
    () => (travel ? routeSegments(lab, travel.from, travel.to) : null),
    [lab, travel],
  );

  const selectedLink = state.selectedLinkId
    ? lab.links.find((link) => link.id === state.selectedLinkId)
    : undefined;
  const badge = selectedLink ? badgeOf(lab, selectedLink) : null;

  // One marker, driven by requestAnimationFrame over the round trip (S23). The state of
  // the lab is never touched per frame: only the packet position and its phase move.
  useEffect(() => {
    if (!travel) {
      setMarker(null);
      return;
    }
    const points = routePolyline(lab, travel.from, travel.to);
    if (!points) {
      setMarker(null);
      onTravelEnd();
      return;
    }

    // With reduced motion the route is still shown for the same time, without the marker.
    if (prefersReducedMotion()) {
      setMarker(null);
      const timer = window.setTimeout(() => onTravelEnd(), ROUND_TRIP_MS);
      return () => window.clearTimeout(timer);
    }

    let frame = 0;
    const startedAt = performance.now();
    const step = (now: number) => {
      const elapsed = now - startedAt;
      // The phase comes from the elapsed time, not from the progress value: the way out
      // and the way back inflect at the same moment and the colour must follow it (S23).
      setMarker({
        point: pointAlong(points, roundTripProgress(elapsed, ROUND_TRIP_MS)),
        returning: elapsed >= ROUND_TRIP_MS / 2,
      });
      if (elapsed >= ROUND_TRIP_MS) {
        setMarker(null);
        onTravelEnd();
        return;
      }
      frame = window.requestAnimationFrame(step);
    };
    frame = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frame);
  }, [travel, lab, onTravelEnd]);

  // A selected cable goes away with Supr or Retroceso (S33), never from a text field.
  useEffect(() => {
    const linkId = state.selectedLinkId;
    if (linkId === null) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Delete' && event.key !== 'Backspace') return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName.toLowerCase();
      if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
      if (busy) return;
      event.preventDefault();
      dispatch({ type: 'disconnect-cable', linkId });
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state.selectedLinkId, busy, dispatch]);

  /**
   * The scale «Ajustar» picks now (D96): the whole canvas in the room of the zone, and never
   * under the legible minimum of S117. It is also what a newly loaded lab gets (D100).
   *
   * R3-001: the room is the one the plan gets once it no longer overflows, not the client box of
   * a zone that is showing the bars of its own overflow, which is a scrollbar narrower and
   * shorter and used to cost a whole percent of the scale.
   */
  const fitToZone = useCallback(() => {
    const viewport = viewportRef.current;
    const room: ScreenSize =
      viewport === null ? { width: 0, height: 0 } : measureRoom(viewport);
    const percent = fitPercent(room);
    // The same room answers the same scale: a zone that is being observed while it settles asks
    // for no render of its own, and «Ajustar» still takes a chosen scale back to the fit.
    setZoom((current) =>
      current.fit && current.percent === percent ? current : { percent, fit: true },
    );
  }, []);

  // D100: a new lab — a level, the example, an import, an emptied lab — starts at «Ajustar»,
  // and D98: it starts with the hand up, like any other state of the visit.
  useLayoutEffect(() => {
    fitToZone();
    setHand(false);
  }, [fitToZone, resetZoomKey]);

  // D100: while the scale follows the room, any change of that room re-fits; a scale the student
  // chose stays exactly where it is. R3-001: the room is the one of the zone itself, so it also
  // follows the level strip folding above the body, which resizes nothing of the window.
  useLayoutEffect(() => {
    if (!zoom.fit) return;
    return observeRoom(viewportRef.current, fitToZone);
  }, [zoom.fit, fitToZone]);

  // D98: the hand only promises a drag when the scaled plan really does not fit, and it lets go
  // as soon as the plan fits again — «Ajustar», a smaller scale, and again the room of the zone
  // changing on its own when a neighbour of the canvas folds away or opens (R3-001).
  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (viewport === null) return;
    const update = () => {
      setOverflows(
        viewport.scrollWidth > viewport.clientWidth || viewport.scrollHeight > viewport.clientHeight,
      );
    };
    update();
    return observeRoom(viewport, update);
  }, [zoom.percent]);

  useEffect(() => {
    if (!overflows) setHand(false);
  }, [overflows]);

  // D98: whatever turns the hand off (Escape, the button, the plan fitting, a new lab) also ends
  // a pan in progress, so the rest of that press never scrolls without the hand.
  useEffect(() => {
    if (hand || panRef.current === null) return;
    panRef.current = null;
    swallowClickRef.current = true;
    setPanning(false);
  }, [hand]);

  // D98: Escape leaves the hand, as it closes what the keyboard opened.
  useEffect(() => {
    if (!hand) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setHand(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hand]);

  /**
   * Screen coordinates to canvas coordinates (D99), through the one function of `canvasZoom`:
   * the box of the SVG carries the scale, the border and the scroll of its zone, so a dragged
   * device, a dragged cable, a drop from the palette and a hovered socket all land where the
   * pointer is at any scale and any scroll.
   */
  function toCanvasPoint(clientX: number, clientY: number): Point {
    const svg = svgRef.current;
    if (svg === null) return { x: 0, y: 0 };
    return clientToCanvas(clientX, clientY, svg.getBoundingClientRect());
  }

  /** A scale the student picked: from then on the zoom no longer follows the room (D96). */
  function zoomTo(percent: number): void {
    setZoom({ percent, fit: false });
  }

  function zoomIn(): void {
    const next = nextZoomStep(zoom.percent);
    if (next !== null) zoomTo(next);
  }

  function zoomOut(): void {
    const previous = previousZoomStep(zoom.percent);
    if (previous !== null) zoomTo(previous);
  }

  /**
   * A press while the hand is on begins a pan wherever it lands (S116, D98): on the void, on a
   * device, on a socket or on a cable. With the hand off nothing here runs and every gesture is
   * the one of the canvas before the zoom: a device drags, a cable starts, a click deselects.
   */
  function pressPlan(event: ReactPointerEvent<SVGSVGElement>): void {
    if (!handIsOn || event.button !== 0) return;
    const viewport = viewportRef.current;
    if (viewport === null) return;
    panRef.current = {
      x: event.clientX,
      y: event.clientY,
      scrollLeft: viewport.scrollLeft,
      scrollTop: viewport.scrollTop,
    };
    setPanning(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  /** The hand travels: the zone follows the pointer pixel for pixel (D98). */
  function movePlan(event: ReactPointerEvent<SVGSVGElement>): void {
    const pan = panRef.current;
    const viewport = viewportRef.current;
    if (!handIsOn || pan === null || viewport === null) return;
    viewport.scrollLeft = pan.scrollLeft - (event.clientX - pan.x);
    viewport.scrollTop = pan.scrollTop - (event.clientY - pan.y);
  }

  /** The press ends, or is cancelled: the zone stops following the pointer (D98). */
  function releasePlan(event: ReactPointerEvent<SVGSVGElement>): void {
    if (panRef.current === null) return;
    panRef.current = null;
    setPanning(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  /**
   * The port of `device` under the pointer, if there is one (D59).
   *
   * The hit zone is a radius of 20 viewBox units, bigger than the dot, and it is resolved by
   * distance instead of by drawing a second circle over the first: the LAN sockets of a router
   * sit 17.6 units apart, so two rings of 20 would overlap and the topmost one would always
   * take the press, whatever the student aimed at.
   */
  function portAt(device: Device, clientX: number, clientY: number): PortAnchor | null {
    const found = findPortAt(lab, toCanvasPoint(clientX, clientY));
    if (found === null || found.deviceId !== device.id) return null;
    return portAnchors(device).find((anchor) => anchor.portId === found.portId) ?? null;
  }

  /** The port under the pointer of a pointer event, or `null` when the pointer is in the void. */
  function portHoverAt(device: Device, clientX: number, clientY: number): PortRef | null {
    const anchor = portAt(device, clientX, clientY);
    return anchor === null ? null : { deviceId: device.id, portId: anchor.portId };
  }

  /**
   * A press on a device: inside the ring of a free port it starts a cable (S13, D59), which is
   * still the drag of S13; anywhere else it moves the box of S27.
   *
   * A device the level fixed keeps its place (D84): the cable is still its own — a fixed router is
   * exactly the one the student has to wire — but the box never starts a drag. The press still
   * travels to the group, so the device is selected and configured as any other.
   */
  function pressDevice(event: ReactPointerEvent<SVGGElement>, device: Device) {
    // D98: with the hand on the plan takes the press, so no device is picked up and no cable
    // starts; the event goes on to the canvas, which scrolls.
    if (editingPaused) return;
    const anchor = portAt(device, event.clientX, event.clientY);
    if (anchor !== null && portIsFree(lab, device.id, anchor.portId)) {
      cableDragRef.current = {
        from: { deviceId: device.id, portId: anchor.portId },
        anchor: anchor.point,
      };
      // A drag that has not reached a port yet is a two-point line with no hidden stretch: only the
      // preview of `movePointer` knows where the cable is going (S132, D123).
      setCableDrag({ points: [anchor.point, anchor.point], stretch: 'sockets' });
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    // The Internet node keeps its fixed place (S27), and so does every device of a project.
    if (device.kind === 'internet') return;
    if (lockedIds.includes(device.id)) return;
    const position = renderPosition(device);
    const point = toCanvasPoint(event.clientX, event.clientY);
    dragRef.current = { id: device.id, offset: { x: point.x - position.x, y: point.y - position.y } };
    setDraggingId(device.id);
    onDeviceDragChange(device.id);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  /** One pointer move for both gestures: the cable preview, the dragged box, or a port's label. */
  function movePointer(event: ReactPointerEvent<SVGGElement>, device: Device) {
    const cable = cableDragRef.current;
    if (cable !== null) {
      setCableDrag(
        previewRoute(lab, cable.from, cable.anchor, toCanvasPoint(event.clientX, event.clientY)),
      );
      return;
    }
    const drag = dragRef.current;
    if (drag !== null) {
      const point = toCanvasPoint(event.clientX, event.clientY);
      dispatch({
        type: 'move-device',
        id: drag.id,
        position: clampPosition({ x: point.x - drag.offset.x, y: point.y - drag.offset.y }),
      });
      return;
    }
    // Nothing is being dragged: the pointer is only pointing, and a port announces itself (D59).
    setPortHover(portHoverAt(device, event.clientX, event.clientY));
  }

  /**
   * The pointer is released, or the gesture is cancelled (S11, S13). A cable dropped in the void
   * or on the port it started from is cancelled without a word; a device dropped on the palette
   * is removed.
   */
  function releasePointer(event: ReactPointerEvent<SVGGElement>, cancelled = false) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    const cable = cableDragRef.current;
    if (cable !== null) {
      cableDragRef.current = null;
      setCableDrag(null);
      if (cancelled) return;
      const target = findPortAt(lab, toCanvasPoint(event.clientX, event.clientY));
      if (target === null) return;
      if (target.deviceId === cable.from.deviceId && target.portId === cable.from.portId) return;
      // The reducer answers with the exact reason when the pair is not valid (S13, S14).
      dispatch({ type: 'connect-cable', a: cable.from, b: target });
      return;
    }

    const drag = dragRef.current;
    if (drag === null) return;
    dragRef.current = null;
    setDraggingId(null);
    onDeviceDragChange(null);
    // Dropped back on the palette: the device is removed instead of staying on the canvas
    // (S11). The Internet node never gets here, so it is never deleted this way.
    if (isOverTrash(event.clientX, event.clientY)) {
      dispatch({ type: 'delete-device', id: drag.id });
    }
  }

  function handleDrop(event: DragEvent<SVGSVGElement>) {
    event.preventDefault();
    if (busy) return;
    const raw = event.dataTransfer.getData(PALETTE_MIME) || event.dataTransfer.getData('text/plain');
    const kind = PALETTE_KINDS.find((candidate) => candidate === raw) as DeviceKind | undefined;
    if (!kind) return;
    const point = toCanvasPoint(event.clientX, event.clientY);
    dispatch({
      type: 'add-device',
      kind,
      position: clampPosition({ x: point.x - DEVICE_SIZE / 2, y: point.y - DEVICE_SIZE / 2 }),
      // Dragged or clicked, the device is born with the names of the language on screen (D44).
      names: deviceNames(lang),
    });
  }

  const hovered = state.hoveredId ? getDevice(lab, state.hoveredId) : undefined;
  // A port of the hovered device speaks for itself, so the summary of the device stays away
  // while a socket is being pointed at (D59).
  const tooltip = hovered && portHover === null ? tooltipFor(t, hovered, statuses[hovered.id]) : null;
  const portTip = portHover === null ? null : portTooltipFor(t, lang, lab, portHover);
  const caption = travel
    ? t('canvas.sending', { from: nameOf(t, lab, travel.from), to: nameOf(t, lab, travel.to) })
    : '';
  /** D96: 100 % draws 1240×800 CSS pixels; every other scale is a multiple of that box. */
  const size = canvasSizeAt(zoom.percent);
  const percent = Math.round(zoom.percent);
  const closer = nextZoomStep(zoom.percent);
  const away = previousZoomStep(zoom.percent);

  return (
    <section className="canvas-zone" aria-label={t('canvas.zone')} aria-busy={busy}>
      {/* S23 as amended by Q3: the caption names the trip only, with no transformations. */}
      <p className="canvas-zone__caption" aria-live="polite">
        {caption}
      </p>
      {/* D98: the frame of the plan. When the scaled canvas does not fit, this is what scrolls
          — bars, wheel and touchpad, natively — and the controls of D97 stay outside it, in the
          corner of the zone, so they never leave the screen. */}
      <div
        ref={viewportRef}
        className={`canvas-zone__viewport${hand ? ' canvas-zone__viewport--hand' : ''}${
          panning ? ' canvas-zone__viewport--panning' : ''
        }`}
      >
        <svg
          ref={svgRef}
          className="canvas"
          style={{ width: `${size.width}px`, height: `${size.height}px` }}
          viewBox={`0 0 ${CANVAS.width} ${CANVAS.height}`}
          role="application"
          aria-label={t('canvas.description')}
          onPointerDownCapture={() => {
            // A new press, wherever it lands (cables stop its bubbling), owes no click.
            swallowClickRef.current = false;
          }}
          onPointerDown={pressPlan}
          onPointerMove={movePlan}
          onPointerUp={releasePlan}
          onPointerCancel={releasePlan}
          onClickCapture={(event) => {
            if (!swallowClickRef.current) return;
            swallowClickRef.current = false;
            event.stopPropagation();
          }}
          onDragOver={(event) => {
            event.preventDefault();
            event.dataTransfer.dropEffect = 'copy';
          }}
          onDrop={handleDrop}
        >
            <rect
              className="canvas__background"
              x={0}
              y={0}
              width={CANVAS.width}
              height={CANVAS.height}
              onClick={() => {
                // D98: with the hand on a click on the plan is the end of a drag, never a
                // deselect — and without it, this is the deselect it always was.
                if (editingPaused) return;
                dispatch({ type: 'select', id: null });
                dispatch({ type: 'select-link', linkId: null });
              }}
            />

          {/* D85: the decorative plan of a project level, right after the background and before
              the cables, so everything that matters — cables, circles, devices — stays on top of
              it. It takes no press and no reader (S106). */}
          {floorPlan ? <FloorPlanLayer plan={floorPlan} /> : null}

          {/* D105: the walls of the plan, solid lines over the decorative rooms and under the
              cables, taking neither the pointer nor the reader. */}
          <WallsLayer walls={walls} />

          {/* D123, S133: the wall sockets of the plan, above the walls and under the cables. They
              take neither the pointer nor the reader: a socket is a place the cable goes through,
              and everything the student presses is the cable itself. */}
          <SocketsLayer sockets={lab.sockets ?? []} t={t} />

          {/* Cables first, so a cable never crosses the face of an icon. A cable of a lab with
              rooms runs port → socket → socket → port (S128, D122, D123); the leg inside the wall
              is dashed and translucent, and a lab without rooms keeps the single straight line it
              always had. */}
          <g className="cables">
            {lab.links.map((link) => {
              const points = cableRoute(lab, link);
              if (points === null) return null;
              const selected = state.selectedLinkId === link.id;
              // S132: the fibre hides the stretch that leaves the house, and every other cable
              // hides the one between two sockets (D123).
              const stretch = hiddenStretchOf(
                getDevice(lab, link.a.deviceId)?.kind,
                getDevice(lab, link.b.deviceId)?.kind,
              );
              // One target for the whole route (S33, D123): the polyline takes the press, the
              // focus and the keyboard, never one leg at a time.
              const pick = cableHitProps(t, lab, link, handIsOn, busy, dispatch);
              return (
                <g key={link.id}>
                  {cableLegs(points, stretch).map((leg, index) => (
                    <line
                      key={index}
                      className={`cable${leg.hidden ? ' cable--hidden' : ''}${selected ? ' cable--selected' : ''}`}
                      x1={leg.from.x}
                      y1={leg.from.y}
                      x2={leg.to.x}
                      y2={leg.to.y}
                    />
                  ))}
                  {/* Wide invisible stroke: picking a 2px cable with the pointer is otherwise a
                      lottery (S33). */}
                  {points.length > 2 ? (
                    <path className="cable__hit" d={routePath(points)} {...pick} />
                  ) : (
                    <line
                      className="cable__hit"
                      x1={points[0].x}
                      y1={points[0].y}
                      x2={points[1].x}
                      y2={points[1].y}
                      {...pick}
                    />
                  )}
                </g>
              );
            })}
            {cableDrag
              ? cableLegs(cableDrag.points, cableDrag.stretch).map((leg, index) => (
                  <line
                    key={index}
                    className={`cable cable--preview${leg.hidden ? ' cable--hidden' : ''}`}
                    x1={leg.from.x}
                    y1={leg.from.y}
                    x2={leg.to.x}
                    y2={leg.to.y}
                    pointerEvents="none"
                  />
                ))
              : null}
          </g>

          {/* The route the packet travels, behind the devices so the icons stay readable.
              One stroke per leg: solid over a cable, dashed over the fictitious WiFi leg (S23). */}
          {travel && routeLegs ? (
            <g className="route" pointerEvents="none">
              {routeLegs.map((leg, index) => (
                <path
                  key={`${leg.from.x},${leg.from.y}-${leg.to.x},${leg.to.y}-${index}`}
                  className={`route__stroke${marker?.returning ? ' route__stroke--return' : ''}${leg.hidden ? ' route__stroke--hidden' : ''}`}
                  d={`M ${leg.from.x} ${leg.from.y} L ${leg.to.x} ${leg.to.y}`}
                  strokeDasharray={
                    leg.medium === 'wifi' ? WIFI_DASH : leg.hidden ? HIDDEN_DASH : undefined
                  }
                  pointerEvents="none"
                />
              ))}
            </g>
          ) : null}

          {/* D69, D105: the zone of every emitter, behind the devices and without taking the
              pointer — the two circles while the lab has no walls, and with walls the polygon of
              the exact reach of each band. The router draws nothing while its WiFi is off and an
              unjoined repeater draws nothing, because both are absent from `wifiEmitters` (D67). */}
          <g className="wifi-coverage" pointerEvents="none" aria-hidden="true">
            {wifiEmitters(lab).map((emitter) => (
              <WifiCoverage key={emitter.deviceId} emitter={emitter} walls={walls} />
            ))}
          </g>

          {isEmpty ? (
            <g className="canvas__empty">
              <text x={CANVAS.width / 2} y={CANVAS.height / 2 - 8}>
                {t('canvas.emptyTitle')}
              </text>
              <text x={CANVAS.width / 2} y={CANVAS.height / 2 + 18}>
                {t('canvas.emptyHint')}
              </text>
            </g>
          ) : null}

          {lab.devices.map((device) => {
            const position = renderPosition(device);
            const status = statuses[device.id];
            const selected = state.selectedId === device.id;
            const offline = Boolean(status?.reason);
            const online = status?.hasInternet === true;
            const wifiState = wifiStateOf(lab, device);
            const anchors = portAnchors(device);
            const local = anchors.map((anchor) => ({
              ...anchor,
              local: { x: anchor.point.x - position.x, y: anchor.point.y - position.y },
            }));
            const captionY = DEVICE_SIZE + CAPTION_GAP;
            const overPort = portHover?.deviceId === device.id;
            const locked = lockedIds.includes(device.id);
            return (
              <g
                key={device.id}
                className={`device${draggingId === device.id ? ' device--dragging' : ''}${overPort ? ' device--over-port' : ''}${locked ? ' device--fixed' : ''}`}
                transform={`translate(${position.x} ${position.y})`}
                data-device-id={device.id}
                // D60: the name of the device carries its state, so colour is never the answer.
                // A group, and not a button, because the sockets inside it are buttons of their
                // own and a button may not hold another one.
                role="group"
                aria-label={deviceAriaLabel(t, device, online)}
                onPointerDown={(event) => pressDevice(event, device)}
                onPointerMove={(event) => movePointer(event, device)}
                onPointerUp={(event) => releasePointer(event)}
                onPointerCancel={(event) => releasePointer(event, true)}
                onPointerEnter={(event) => {
                  dispatch({ type: 'hover', id: device.id });
                  setPortHover(portHoverAt(device, event.clientX, event.clientY));
                }}
                onPointerLeave={() => {
                  dispatch({ type: 'hover', id: null });
                  setPortHover(null);
                }}
                onClick={(event) => {
                  event.stopPropagation();
                  // D98: with the hand on a press on a device is the start of a scroll, so it
                  // neither picks the device nor changes the selection.
                  if (editingPaused) return;
                  dispatch({ type: 'select', id: device.id });
                }}
              >
                {selected ? (
                  <rect
                    className="device__selection"
                    x={-SELECTION_INSET}
                    y={-SELECTION_INSET}
                    width={DEVICE_SIZE + SELECTION_INSET * 2}
                    height={DEVICE_SIZE + SELECTION_INSET * 2}
                    rx={16}
                  />
                ) : null}
                <rect
                  className={`device__box${offline ? ' device__box--offline' : ''}`}
                  width={DEVICE_SIZE}
                  height={DEVICE_SIZE}
                  rx={12}
                />
                <g transform={`translate(${(DEVICE_SIZE - GLYPH_SIZE) / 2} ${(DEVICE_SIZE - GLYPH_SIZE) / 2 - 4})`}>
                  <DeviceGlyph kind={device.kind} size={GLYPH_SIZE} />
                </g>
                {wifiState ? <WifiMark state={wifiState} /> : null}
                {/* D84: the padlock of a fixed device, next to its icon. */}
                {locked ? <FixedMark /> : null}
                <text
                  className="device__caption"
                  x={DEVICE_SIZE / 2}
                  y={captionY}
                  textAnchor="middle"
                  fontSize={DEVICE_CAPTION_FONT}
                >
                  {deviceLabel(lang, device, status)}
                </text>

                {/* D60: the state of the device in words, symbol and word together. The Internet
                    node is the exception: it has no state to announce. */}
                {device.kind === 'internet' ? null : (
                  <text
                    className={`device__tag device__tag--${online ? 'online' : 'offline'}`}
                    x={DEVICE_SIZE / 2}
                    y={captionY + STATUS_TAG_GAP}
                    textAnchor="middle"
                    fontSize={STATUS_TAG_FONT}
                    fontWeight={600}
                  >
                    {t(online ? 'canvas.tagOnline' : 'canvas.tagOffline')}
                  </text>
                )}

                {/* Ports on the border of the box, each with its name (S32). */}
                {local.map((anchor) => {
                  const free = portIsFree(lab, device.id, anchor.portId);
                  const label = portLabelPlacement(anchor.side);
                  // Resolved from the catalogue: the geometry only places the dot, it does not name it.
                  const portName = portLabel(lang, device, anchor.portId);
                  const active = portHover?.deviceId === device.id && portHover.portId === anchor.portId;
                  return (
                    <g key={anchor.portId}>
                      {/* The ring of D59, under the dot so the dot itself stays readable. */}
                      {active ? (
                        <circle
                          className="port__ring"
                          cx={anchor.local.x}
                          cy={anchor.local.y}
                          r={PORT_RADIUS + PORT_RING_GAP}
                          aria-hidden="true"
                        />
                      ) : null}
                      <circle
                        className={`port ${free ? 'port--free' : 'port--used'}${active ? ' port--active' : ''}`}
                        cx={anchor.local.x}
                        cy={anchor.local.y}
                        r={PORT_RADIUS}
                        aria-hidden="true"
                      />
                      {/* The invisible hit zone of D59 and the keyboard door to its label. The
                          press itself is resolved by distance on the device group, so two
                          neighbouring rings never fight over the same point. */}
                      <circle
                        className="port__hit"
                        cx={anchor.local.x}
                        cy={anchor.local.y}
                        r={PORT_HIT_RADIUS}
                        role="button"
                        tabIndex={0}
                        aria-label={t('canvas.portLabel', { device: device.name, port: portName })}
                        onFocus={() => setPortHover({ deviceId: device.id, portId: anchor.portId })}
                        onBlur={() => setPortHover(null)}
                      >
                        <title>{portName}</title>
                      </circle>
                      <text
                        className="port__label"
                        x={anchor.local.x + label.dx}
                        y={anchor.local.y + label.dy}
                        textAnchor={label.anchor}
                        fontSize={PORT_LABEL_FONT}
                      >
                        {anchor.label}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* Delete badge of the selected cable, above everything else (S33). */}
          {badge && selectedLink ? (
            <g
              className="cable__badge"
              transform={`translate(${badge.x} ${badge.y})`}
              role="button"
              aria-label={t('canvas.deleteCable')}
              onClick={(event) => {
                event.stopPropagation();
                if (editingPaused) return;
                dispatch({ type: 'disconnect-cable', linkId: selectedLink.id });
              }}
            >
              <circle r={DELETE_BADGE_RADIUS} />
              <text textAnchor="middle" y={4}>
                ×
              </text>
            </g>
          ) : null}

          {marker ? (
            <circle
              className={`packet${marker.returning ? ' packet--return' : ''}`}
              cx={marker.point.x}
              cy={marker.point.y}
              r={PACKET_RADIUS}
              pointerEvents="none"
            />
          ) : null}

          {tooltip ? (
            <g className="tooltip" transform={`translate(${tooltip.x} ${tooltip.y})`} pointerEvents="none">
              <rect width={tooltip.width} height={tooltip.height} rx={8} />
              {tooltip.lines.map((line, index) => (
                <text
                  key={`${line.text}-${index}`}
                  className={`tooltip__line tooltip__line--${line.tone}`}
                  x={TOOLTIP_PADDING}
                  y={TOOLTIP_PADDING + TOOLTIP_LINE_HEIGHT * (index + 1) - 3}
                >
                  {line.text}
                </text>
              ))}
            </g>
          ) : null}

          {/* The floating label of a port (D59): «LAN 3 · libre» or «Ocupado por Portátil-1». */}
          {portTip ? (
            <g
              className="tooltip tooltip--port"
              transform={`translate(${portTip.x} ${portTip.y})`}
              pointerEvents="none"
            >
              <rect width={portTip.width} height={portTip.height} rx={8} />
              <text className="tooltip__line tooltip__line--plain" x={TOOLTIP_PADDING} y={TOOLTIP_PADDING + 8}>
                {portTip.text}
              </text>
            </g>
          ) : null}
        </svg>
      </div>

      {/* D97: the small group of the zoom, in the corner of the zone and above the plan. Real
          buttons, each with its accessible name, and the percentage announced without
          interrupting. */}
      <div className="canvas-zoom" role="group" aria-label={t('canvas.zoomGroup')}>
        <button
          type="button"
          className="canvas-zoom__button"
          aria-label={t('canvas.zoomOut')}
          disabled={away === null}
          onClick={zoomOut}
        >
          <span aria-hidden="true">−</span>
        </button>
        <p className="canvas-zoom__percent" aria-live="polite">
          {t('canvas.zoomPercent', { percent })}
        </p>
        <button
          type="button"
          className="canvas-zoom__button"
          aria-label={t('canvas.zoomIn')}
          disabled={closer === null}
          onClick={zoomIn}
        >
          <span aria-hidden="true">+</span>
        </button>
        <button
          type="button"
          className="canvas-zoom__button canvas-zoom__button--fit"
          aria-label={t('canvas.zoomFitLabel')}
          onClick={fitToZone}
        >
          {t('canvas.zoomFit')}
        </button>
        {/* D98: the hand turns a drag into a scroll. It is only offered while there is something
            to move, and it holds its state in `aria-pressed`, never in colour alone. */}
        <button
          type="button"
          className="canvas-zoom__button canvas-zoom__button--hand"
          aria-label={t('canvas.pan')}
          aria-pressed={hand}
          disabled={!overflows}
          onClick={() => setHand((on) => !on)}
        >
          <HandIcon />
        </button>
      </div>
    </section>
  );
}

/**
 * The hand of D98, drawn rather than written: the button says «Mover el plano» in its accessible
 * name, so the drawing needs neither a word nor a reader.
 */
function HandIcon() {
  return (
    <svg
      className="canvas-zoom__icon"
      viewBox="0 0 24 24"
      width={20}
      height={20}
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M7 12.5V8.5a1.5 1.5 0 0 1 3 0V12" />
      <path d="M10 11.5V6.5a1.5 1.5 0 0 1 3 0V12" />
      <path d="M13 11.5V7.5a1.5 1.5 0 0 1 3 0V12" />
      <path d="M16 12V9.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1.4a6 6 0 0 1-6-6v-2.6a1.5 1.5 0 0 1 3 0V14" />
    </svg>
  );
}

/** The two circles of D69, in the order they are drawn: the big 2,4 GHz one first. */
const COVERAGE_CIRCLES: readonly { band: WifiBand; radius: number; label: UiKey; className: string }[] = [
  { band: '2.4', radius: WIFI_RANGE['2.4'], label: 'band.24', className: 'wifi-coverage__band--2-4' },
  { band: '5', radius: WIFI_RANGE['5'], label: 'band.5', className: 'wifi-coverage__band--5' },
];

/**
 * Rays of the polygon of D105: about 180, which is one every two degrees. The shape reads as a
 * curve at the zoom of the canvas and no wall of a plan is wide or narrow enough to fall between
 * two neighbouring rays.
 */
const COVERAGE_RAYS = 180;

/**
 * Room kept between the label of a polygon and the border of the canvas (D69): the same three
 * numbers `wifiLabel` keeps for the label of a circle. They are repeated here because the anchor
 * of a polygon is one of its vertices and not a point of a circle, so the circle helper cannot
 * place it; the rule they encode — the whole text stays inside the viewBox — is the same.
 */
const POLYGON_LABEL_MARGIN_X = 8;
const POLYGON_LABEL_MARGIN_Y = 20;
const POLYGON_LABEL_HALF_WIDTH = 40;

/** The vertices of the zone of one band, as text for the `points` attribute of the polygon. */
function polygonPoints(points: readonly Point[]): string {
  return points.map((point) => `${rounded(point.x)},${rounded(point.y)}`).join(' ');
}

/** Two decimals of a viewBox unit: enough for the shape, and short enough for the markup. */
function rounded(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * The zone of one band when the plan has walls (D105, D103): about 180 rays of `reachAlong`,
 * which is the exact edge of the point check, drawn around the point the domain measures from —
 * the position of the emitter, which `LabCanvas` places at the corner of its box — so a device
 * inside the shape is a device the diagnosis covers.
 */
function coveragePolygon(emitter: WifiEmitter, band: WifiBand, walls: readonly Wall[]): Point[] {
  const points: Point[] = [];
  for (let index = 0; index < COVERAGE_RAYS; index += 1) {
    const angle = (index / COVERAGE_RAYS) * Math.PI * 2;
    const reach = reachAlong(emitter, angle, band, walls);
    points.push({
      x: rounded(emitter.position.x + Math.cos(angle) * reach),
      y: rounded(emitter.position.y + Math.sin(angle) * reach),
    });
  }
  return points;
}

/** Where the label of a polygon is written, and the side its text grows towards (D69). */
interface PolygonLabel {
  point: Point;
  anchor: 'start' | 'middle' | 'end';
}

/**
 * The label of a polygon (D105, D69): its highest vertex that also fits inside the canvas, ties
 * going to the left, so the words sit on the shape they name and never leave the plan.
 */
function polygonLabel(points: readonly Point[]): PolygonLabel | null {
  let best: Point | null = null;
  for (const point of points) {
    if (!holdsPolygonLabel(point)) continue;
    const higher = best === null || point.y < best.y || (point.y === best.y && point.x < best.x);
    if (higher) best = point;
  }
  return best === null ? null : { point: best, anchor: polygonAnchorFor(best.x) };
}

function holdsPolygonLabel(point: Point): boolean {
  return (
    point.x >= POLYGON_LABEL_MARGIN_X &&
    point.x <= CANVAS.width - POLYGON_LABEL_MARGIN_X &&
    point.y >= POLYGON_LABEL_MARGIN_Y &&
    point.y <= CANVAS.height - POLYGON_LABEL_MARGIN_Y
  );
}

function polygonAnchorFor(x: number): PolygonLabel['anchor'] {
  if (x <= POLYGON_LABEL_HALF_WIDTH) return 'start';
  if (x >= CANVAS.width - POLYGON_LABEL_HALF_WIDTH) return 'end';
  return 'middle';
}

/**
 * The zone of one emitter (S92, D69, D105): the two circles of D69 while the lab has no walls,
 * and with them one polygon per band, of the same colours, with the same label and in the same
 * order — 2,4 GHz first, because it is the big one. Everything is hidden from the reader and
 * from the pointer: the same information is written in the panel, so nothing is lost and no
 * press is stolen from the canvas.
 */
function WifiCoverage({ emitter, walls }: { emitter: WifiEmitter; walls: readonly Wall[] }) {
  const { t } = useI18n();
  // The circles are drawn around the centre of the box (D63); the polygon of D105 around the
  // very point the domain measures from, so the shape and the diagnosis agree.
  const centre = { x: emitter.position.x + DEVICE_SIZE / 2, y: emitter.position.y + DEVICE_SIZE / 2 };

  return (
    <g className="wifi-coverage__emitter" data-emitter-id={emitter.deviceId}>
      {COVERAGE_CIRCLES.map(({ band, radius, label, className }) => {
        const polygon = walls.length === 0 ? null : coveragePolygon(emitter, band, walls);
        // The label sits on the outline: the highest point of the circle (D69) or the highest
        // vertex of the polygon that holds the text.
        const placed = polygon === null ? wifiLabel(centre, radius) : polygonLabel(polygon);
        return (
          <g key={band} className="wifi-coverage__band">
            {polygon === null ? (
              <circle
                className={`wifi-coverage__circle ${className}`}
                data-band={band}
                cx={centre.x}
                cy={centre.y}
                r={radius}
                pointerEvents="none"
                aria-hidden="true"
              />
            ) : (
              <polygon
                className={`wifi-coverage__area ${className}`}
                data-band={band}
                points={polygonPoints(polygon)}
                pointerEvents="none"
                aria-hidden="true"
              />
            )}
            {placed === null ? null : (
              <text
                className={`wifi-coverage__label ${className}`}
                data-band={band}
                x={placed.point.x}
                y={placed.point.y}
                textAnchor={placed.anchor}
                fontSize={WIFI_LABEL_FONT}
                pointerEvents="none"
                aria-hidden="true"
              >
                {t(label)}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}

/** The three WiFi states of the canvas mark (S34, D48). */
type WifiState = 'online' | 'off' | 'idle';

/**
 * The class of each state, which is where the colour lives (D48): green joined, neutral grey
 * while the radio is on and the device has not joined, and nothing is drawn while it is off.
 */
const WIFI_STATE_CLASS: Record<WifiState, string> = {
  online: 'device__wifi--online',
  off: 'device__wifi--off',
  idle: 'device__wifi--idle',
};

const WIFI_STATE_TITLE: Record<WifiState, UiKey> = {
  online: 'canvas.wifiOnline',
  off: 'canvas.wifiOff',
  idle: 'canvas.wifiDisconnected',
};

/**
 * WiFi state of a device (S34, D48): the router is connected while it broadcasts, a client is
 * connected when it is associated, off while its interface is down — and then nothing is drawn —
 * and idle when the interface is up but it has not joined the network. A repeater has no
 * association to remember: it is connected while it is joined to the router (D67). `null` for
 * the devices without WiFi, which keep no mark at all.
 */
function wifiStateOf(lab: Lab, device: Device): WifiState | null {
  if (!CAPABILITIES[device.kind].wifi) return null;
  if (!device.wifiEnabled) return 'off';
  if (device.kind === 'router') return 'online';
  if (device.kind === 'repeater') return repeaterUplink(lab, device) === null ? 'idle' : 'online';
  return device.wifiAssociated ? 'online' : 'idle';
}

/**
 * WiFi state on the canvas (S10, S34, D48): green when the device is joined, neutral grey while
 * the radio is on and it has not joined, and no mark at all while the radio is off. Red belongs
 * to «Sin salida a Internet» and never to a WiFi state.
 */
function WifiMark({ state }: { state: WifiState }) {
  const { t } = useI18n();
  // D48: a device with its radio off carries no mark; the names of the other states stay.
  if (state === 'off') return null;
  const title = t(WIFI_STATE_TITLE[state]);
  return (
    <g
      className={`device__wifi ${WIFI_STATE_CLASS[state]}`}
      transform={`translate(${DEVICE_SIZE - 22} 7)`}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      pointerEvents="none"
      // The state is colour-only in CSS, so the accessible name is what carries it for
      // assistive technology (S34).
      role="img"
      aria-label={title}
    >
      <title>{title}</title>
      <path d="M0 4.5a10 10 0 0 1 12 0" />
      <path d="M2.4 7.8a6.4 6.4 0 0 1 7.2 0" />
      <path d="M4.8 11a2.8 2.8 0 0 1 2.4 0" />
    </g>
  );
}

/**
 * The padlock of a device the level fixed (D84). It sits in the upper left corner of the box, the
 * mirror of the WiFi mark, and its accessible name is the word the catalogue gives it — «Fijo» /
 * "Fixed" — because a mark that only draws a shape says nothing to a reader of the screen.
 */
function FixedMark() {
  const { t } = useI18n();
  const title = t('canvas.fixed');
  return (
    <g
      className="device__fixed"
      transform="translate(8 9)"
      strokeWidth={1.6}
      strokeLinecap="round"
      pointerEvents="none"
      role="img"
      aria-label={title}
    >
      <title>{title}</title>
      <rect className="device__fixed-body" x={0} y={6.5} width={12} height={9} rx={2} stroke="none" />
      <path className="device__fixed-shackle" d="M2.6 6.5V4.4a3.4 3.4 0 0 1 6.8 0v2.1" fill="none" />
    </g>
  );
}

/**
 * Where the badge that deletes the selected cable hangs (S33, D123): the middle of the whole route,
 * measured by length, so it sits on the cable the student sees — also when that cable crosses a
 * wall and part of it is hidden.
 */
function badgeOf(lab: Lab, link: Link): Point | null {
  const points = cableRoute(lab, link);
  return points === null ? null : middleOfRoute(points);
}

/**
 * The press, the keyboard and the name of the whole cable (S33, D123): the same props go to the
 * `<line>` of a straight cable and to the `<path>` of one that crosses a wall, so both are one
 * single target with one single door.
 */
function cableHitProps(
  t: Translate,
  lab: Lab,
  link: Link,
  handIsOn: boolean,
  busy: boolean,
  dispatch: Dispatch<LabAction>,
) {
  return {
    role: 'button' as const,
    tabIndex: 0,
    'aria-label': t('canvas.cableBetween', {
      from: nameOf(t, lab, link.a.deviceId),
      to: nameOf(t, lab, link.b.deviceId),
    }),
    onPointerDown: (event: ReactPointerEvent<SVGElement>) => {
      // D98: with the hand on the press belongs to the plan, so the cable never swallows it.
      if (handIsOn) return;
      event.stopPropagation();
    },
    onClick: (event: ReactMouseEvent<SVGElement>) => {
      if (handIsOn) return;
      event.stopPropagation();
      if (busy) return;
      dispatch({ type: 'select-link', linkId: link.id });
    },
    onKeyDown: (event: ReactKeyboardEvent<SVGElement>) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      if (busy) return;
      dispatch({ type: 'select-link', linkId: link.id });
    },
  };
}

/**
 * The polyline a cable being dragged draws (D123), as the points of the canvas and the stretch of
 * them that is the hidden one.
 *
 * The pointer is over a port of another device: the preview goes through the wall sockets of the
 * two rooms when the domain gives the pair a way through them, exactly as the cable will once it
 * is dropped — the student sees the cable arrive where it will really run. The fibre is one more
 * cable (S132): its preview enters by the socket of the room of the router and hides the stretch
 * that leaves the house. Everywhere else — the void, the port it started at, a pair it cannot
 * join, a room without a socket — the preview is the straight line of S13, which is what a refusal
 * is drawn on before the banner explains it.
 */
function previewRoute(
  lab: Lab,
  from: PortRef,
  anchor: Point,
  pointer: Point,
): { points: Point[]; stretch: HiddenStretch } {
  const target = findPortAt(lab, pointer);
  if (target !== null) {
    const waypoints = cableWaypoints(lab, from, target);
    if (waypoints.length > 0) {
      const stretch = hiddenStretchOf(getDevice(lab, from.deviceId)?.kind, getDevice(lab, target.deviceId)?.kind);
      return { points: [anchor, ...waypoints, portAnchorFor(lab, target) ?? pointer], stretch };
    }
  }
  return { points: [anchor, pointer], stretch: 'sockets' };
}

/**
 * The wall sockets of the plan (D123, S133): a big orange plate on the wall of its room, with the
 * border of the connector, the hole of the jack, its notch and its four contacts.
 *
 * It sits above the walls and below the cables, it takes neither the pointer nor the reader — a
 * socket says nothing the cable does not say — and it is drawn only by the labs that carry them
 * (D117). The plate is told apart from the wall by its colour and by its size, and it carries a
 * `<title>` with its name, so the pointer resting on it says what it is (S133).
 */
function SocketsLayer({ sockets, t }: { sockets: readonly WallSocket[]; t: Translate }) {
  if (sockets.length === 0) return null;
  return (
    <g className="sockets" aria-hidden="true" pointerEvents="none">
      {sockets.map((socket) => (
        <g
          key={socket.id}
          className="socket"
          data-socket-id={socket.id}
          data-room-id={socket.roomId}
          transform={`translate(${socket.x} ${socket.y})`}
        >
          <rect
            className="socket__plate"
            x={-SOCKET_PLATE.width / 2}
            y={-SOCKET_PLATE.height / 2}
            width={SOCKET_PLATE.width}
            height={SOCKET_PLATE.height}
            rx={3}
          />
          {/* The hole of the connector, with the notch of the jack cut into its top edge. */}
          <path className="socket__hole" d={SOCKET_HOLE_PATH} />
          {/* The four contacts of the RJ45, drawn over the hole in the colour of the plate. */}
          {SOCKET_CONTACTS.map((x) => (
            <line key={x} className="socket__contacts" x1={x} y1={-1} x2={x} y2={2} />
          ))}
          <title>{t('canvas.wallSocket')}</title>
        </g>
      ))}
    </g>
  );
}

/**
 * Port name next to the dot, pushed away from the box so it never covers the icon (S32).
 *
 * The two ports that hang on the bottom edge (the LAN sockets of the router and the WAN of the
 * Internet node) write their name *inside* the box instead: with the 22-unit captions and the
 * 18-unit status tag of D59 and D60, the 56 units between two rows of the frozen grid no longer
 * hold a name below the dot, the caption and the tag. Only the label moves; the dot and the box
 * stay exactly where they were.
 */
function portLabelPlacement(side: PortSide): {
  dx: number;
  dy: number;
  anchor: 'middle' | 'start' | 'end';
} {
  switch (side) {
    case 'top':
      return { dx: 0, dy: -PORT_RADIUS - 4, anchor: 'middle' };
    case 'bottom':
      return { dx: 0, dy: -PORT_RADIUS - 4, anchor: 'middle' };
    case 'left':
      return { dx: -PORT_RADIUS - 4, dy: 3.5, anchor: 'end' };
    case 'right':
      return { dx: PORT_RADIUS + 4, dy: 3.5, anchor: 'start' };
  }
}

/** Was the pointer released over the palette, which acts as the trash zone (S11)? */
function isOverTrash(clientX: number, clientY: number): boolean {
  if (typeof document.elementFromPoint !== 'function') return false;
  // `closest` is undefined when nothing is under the pointer, and comparing that with
  // null made "released outside the page" read as "over the trash".
  return Boolean(document.elementFromPoint(clientX, clientY)?.closest(TRASH_SELECTOR));
}

function nameOf(t: Translate, lab: Lab, deviceId: string): string {
  return getDevice(lab, deviceId)?.name ?? t('canvas.unknownDevice');
}

/**
 * Calls `onRoom` whenever the room of the canvas zone changes (R3-001).
 *
 * The zone is observed itself instead of the window, because the layout of the page changes the
 * room without any window event: the level panel spans the whole width above the body, so folding
 * it or opening its brief resizes the canvas with the window untouched. `ResizeObserver` is the
 * browser's own answer to that; the `resize` of the window stays as the fallback of an
 * environment that has none, such as jsdom. A zone that is not on screen yet is no exception:
 * every other change of the room comes with a window that resized too.
 */
function observeRoom(viewport: HTMLElement | null, onRoom: () => void): () => void {
  if (viewport !== null && typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(() => onRoom());
    // The border box is the room «Ajustar» measures (R3-001): the bars of the scroll, which only
    // shrink the content box, are no reason to re-fit and cannot make the observer loop.
    observer.observe(viewport, { box: 'border-box' });
    return () => observer.disconnect();
  }
  window.addEventListener('resize', onRoom);
  return () => window.removeEventListener('resize', onRoom);
}

/**
 * The room the plan gets inside its zone once it stops overflowing (R3-001), read from the
 * viewport itself: its border box and its border, which no scrollbar moves, instead of a client
 * box the bars of S118 shrink while «Ajustar» is being asked. jsdom applies no sheet, so the
 * border it reports is empty and the offset box is the room.
 */
function measureRoom(viewport: HTMLElement): ScreenSize {
  const style = typeof window.getComputedStyle === 'function' ? window.getComputedStyle(viewport) : null;
  const px = (value: string | null | undefined): number => {
    const number = Number.parseFloat(value ?? '');
    return Number.isFinite(number) ? number : 0;
  };
  return roomOfViewport({
    client: { width: viewport.clientWidth, height: viewport.clientHeight },
    offset: { width: viewport.offsetWidth, height: viewport.offsetHeight },
    border: {
      width: px(style?.borderLeftWidth) + px(style?.borderRightWidth),
      height: px(style?.borderTopWidth) + px(style?.borderBottomWidth),
    },
  });
}

/** Some students ask their system for less motion; then the route shows without the marker. */
function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** The one-line floating label of a port (D59), in canvas coordinates. */
interface PortTip {
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
}

/**
 * Label of the port under the pointer or holding the focus (D59): `LAN 3 · libre` while it is
 * free, `Ocupado por Portátil-1` while a cable is plugged into it. It is placed next to the dot
 * and kept inside the canvas, so it never covers the socket it names.
 */
function portTooltipFor(t: Translate, lang: Lang, lab: Lab, port: PortRef): PortTip | null {
  const device = getDevice(lab, port.deviceId);
  if (device === undefined) return null;
  const anchor = portAnchors(device).find((candidate) => candidate.portId === port.portId);
  if (anchor === undefined) return null;

  const free = portIsFree(lab, device.id, anchor.portId);
  const text = free
    ? t('canvas.portFree', { port: portLabel(lang, device, anchor.portId) })
    : t('canvas.portOccupied', { device: occupantOf(lab, port) ?? t('canvas.unknownDevice') });

  const width = text.length * TOOLTIP_CHAR_WIDTH + TOOLTIP_PADDING * 2;
  const height = PORT_TOOLTIP_HEIGHT;
  const right = anchor.point.x + PORT_RADIUS + 10;
  const x = right + width <= CANVAS.width - 8 ? right : anchor.point.x - PORT_RADIUS - 10 - width;
  const y = Math.min(Math.max(anchor.point.y - height - 6, 8), CANVAS.height - height - 8);
  return { x: Math.max(x, 8), y, width, height, text };
}

/** Name of the device plugged into a port, or `null` while it is free (D59). */
function occupantOf(lab: Lab, port: PortRef): string | null {
  for (const link of lab.links) {
    const other = samePort(link.a, port) ? link.b : samePort(link.b, port) ? link.a : null;
    if (other === null) continue;
    return getDevice(lab, other.deviceId)?.name ?? null;
  }
  return null;
}

function samePort(a: PortRef, b: PortRef): boolean {
  return a.deviceId === b.deviceId && a.portId === b.portId;
}

/**
 * Accessible name of a device (D60): its name and its state, `Router, navega`. The Internet node
 * has no state, so it announces its name alone.
 */
function deviceAriaLabel(t: Translate, device: Device, online: boolean): string {
  if (device.kind === 'internet') return device.name;
  const status = t(online ? 'canvas.statusWordOnline' : 'canvas.statusWordOffline');
  return t('canvas.deviceStatus', { device: device.name, status });
}

/** Hover summary (S29): name, IP when it has one and whether it has Internet access. */
function tooltipFor(
  t: Translate,
  device: Device,
  status: DeviceStatus | undefined,
): Tooltip {
  const position = renderPosition(device);
  const ip = status?.ip ?? null;
  const hasInternet = status?.hasInternet ?? false;
  const lines: Tooltip['lines'] = [{ text: device.name, tone: 'plain' }];
  if (ip) lines.push({ text: ip, tone: 'plain' });
  lines.push({
    text: hasInternet ? t('status.online') : t('status.offline'),
    tone: hasInternet ? 'online' : 'offline',
  });

  const longest = lines.reduce((width, line) => Math.max(width, line.text.length), 0);
  const width = longest * TOOLTIP_CHAR_WIDTH + TOOLTIP_PADDING * 2;
  const height = lines.length * TOOLTIP_LINE_HEIGHT + TOOLTIP_PADDING * 2 - 6;
  const centred = position.x + DEVICE_SIZE / 2 - width / 2;
  const x = Math.min(Math.max(centred, 8), CANVAS.width - width - 8);
  const above = position.y - height - 12;
  const y = above >= 8 ? above : position.y + DEVICE_SIZE + CAPTION_GAP + STATUS_TAG_GAP + 12;

  return { x, y, width, height, lines };
}
