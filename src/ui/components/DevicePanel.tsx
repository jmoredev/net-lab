import { useEffect, useState, type Dispatch, type ReactNode } from 'react';
import {
  repeaterUplink,
  wallsBetween,
  wifiLinkFor,
  type WifiBand,
  type WifiLink,
} from '../../domain/coverage';
import type { DeviceStatus, Diagnosis } from '../../domain/diagnostics';
import type { LevelId } from '../../domain/levels';
import { availablePorts, getDevice, portsOf, type Lab, type Link } from '../../domain/lab';
import {
  CAPABILITIES,
  type AddressingMode,
  type Device,
  type DiagnosticMessageCode,
} from '../../domain/types';
import { resolveDiagnosis } from '../../i18n';
import { useI18n } from '../../i18n/LanguageProvider';
import type { Lang, MessageKey, MessageParams, UiKey } from '../../i18n/types';
import { ANALOGIES, type AnalogyKey } from '../analogies';
import { deviceKindLabel, modeLabel, deviceLabel, portLabel } from '../format';
import type { LabAction, LabState, PanelBlock, PanelFailure } from '../labReducer';
import { hintKey, optionKey, quizAppliesTo, quizOptions, reasonHidden, type QuizGate } from '../quiz';
import { withRoomName } from '../roomNames';
import { DeviceGlyph } from './DeviceGlyph';
import { AnalogyLists } from './DictionaryDialog';

/**
 * Why a packet could not leave: the diagnosis of the device that blocks it, or the fact
 * that no route exists at all (S23). The catalogue turns it into a sentence, so the reason
 * is never a string carried across components.
 */
export interface SendProblem {
  key: MessageKey;
  params?: MessageParams;
  /**
   * The device whose diagnosis blocks the packet, while its reason has to stay hidden (S76,
   * D41). The send result names it and sends the student to the quiz instead of printing the
   * reason.
   */
  blocker?: { id: string; name: string; code: DiagnosticMessageCode };
}

export interface DevicePanelProps {
  state: LabState;
  statuses: Record<string, DeviceStatus>;
  dispatch: Dispatch<LabAction>;
  /** True while an animation runs: sending again is disabled (S23). */
  busy: boolean;
  /** Starts a trip; returns the reason shown when there is no route, or null on success. */
  onSend: (fromId: string, toId: string) => SendProblem | null;
  /** The reveal gate of the session: which pairs may show their reason (S79). */
  quiz: QuizGate;
  /** True while a level is being played: there every reason opens the quiz (D41). */
  inLevel: boolean;
  /** Called after the gate changes, so the panel and the send result read it again. */
  onQuizChange: () => void;
  /**
   * D84: the devices the active level fixed in place. The panel of one of them explains it and
   * offers no way to remove it; everything else in the panel works as it always did.
   */
  lockedIds: readonly string[];
  /**
   * D120: the level on screen, which is what knows the plan of the house and, with it, the name of
   * a room. A refusal about a cable between rooms carries the id of the room without a wall socket,
   * and the block that shows it writes its name from here. `null` — outside a level, an imported
   * case — leaves the sentence with the word the interface always has («esa habitación»).
   */
  levelId?: LevelId | null;
}

/**
 * The panel of the selected device, in the order of the artboard 05 (D47): what the student
 * needs first — the type and its name, whether it reaches the Internet, and the diagnosis or
 * the question — then the connections and its address, which a level always asks for, and
 * finally the technical detail behind two closed disclosures. The concepts of the end are one
 * more closed disclosure (D46).
 *
 * Every block carries `data-block`, which is the order this panel promises and the contract
 * the tests read: `type`, `status`, `diagnosis`, `configuration` (router only), `connections`,
 * `address`, `technical`, `send`, `delete` and `concepts`.
 */
export function DevicePanel({
  state,
  statuses,
  dispatch,
  busy,
  onSend,
  quiz,
  inLevel,
  onQuizChange,
  lockedIds,
  levelId = null,
}: DevicePanelProps) {
  const { t, lang } = useI18n();
  const { lab } = state;
  const device = state.selectedId ? getDevice(lab, state.selectedId) : undefined;
  /**
   * D51 and D120: the failure of the last action of the panel, with the room it names already
   * written in the language on screen. Every block of the panel reads this one value, so no block
   * can print the raw id of a room and none of them can disagree with the banner of the canvas.
   */
  const panelFailure: PanelFailure | null =
    state.panelFailure === null
      ? null
      : { ...state.panelFailure, params: withRoomName(t, levelId, state.panelFailure.params, lab.plan ?? null) };
  /** The term whose «?» is open: only one glossary at a time (D46). */
  const [openTerm, setOpenTerm] = useState<AnalogyKey | null>(null);
  // A glossary belongs to the device whose term it explains: it never follows the student.
  const selectedId = device?.id;
  useEffect(() => setOpenTerm(null), [selectedId]);

  if (!device) return null;

  const glossary: Glossary = {
    open: openTerm,
    onToggle: (term) => setOpenTerm((current) => (current === term ? null : term)),
  };
  const caps = CAPABILITIES[device.kind];
  const status = statuses[device.id];
  const isInternet = device.kind === 'internet';
  /** D84: a device of a project level, which is configured but neither moved nor removed. */
  const isFixed = lockedIds.includes(device.id);
  const online = status?.hasInternet === true;
  /** Whether the device has any way to connect: a socket to plug or an address to configure. */
  const hasConnections = caps.addressable || caps.ports.length > 0;
  /** D47.7: the send block needs an endpoint, and a device with no address cannot be one. */
  const canSend = device.kind !== 'switch' && device.kind !== 'repeater';

  return (
    <aside className="panel" aria-label={t('panel.label')}>
      {/* D47.1: the type, with its icon, and the name the student can edit. */}
      <header className="panel__header" data-block="type">
        <p className="panel__kind">
          <DeviceGlyph kind={device.kind} size={24} />
          <span className="panel__kind-label">{deviceKindLabel(lang, device.kind)}</span>
        </p>
        {isInternet ? (
          <h2 className="panel__name-static">{device.name}</h2>
        ) : (
          <>
            <NameField device={device} dispatch={dispatch} />
            <PanelFailure failure={panelFailure} block="type" />
          </>
        )}
      </header>

      {isInternet ? <p className="panel__note">{t('panel.internetFixed')}</p> : null}
      {isFixed && !isInternet ? <p className="panel__note">{t('panel.fixedNote')}</p> : null}

      {/* D47.2: whether it reaches the Internet, said out loud and never only in colour. */}
      <p
        className={`panel__status panel__status--${online ? 'online' : 'offline'}`}
        data-block="status"
      >
        <span className="panel__status-mark" aria-hidden="true">
          {online ? '✓' : '✕'}
        </span>
        {t(online ? 'status.online' : 'status.offline')}
      </p>

      {/* D65 and D67: the band and the emitter a client reaches the network with, or the join
          of a repeater. A client out of coverage says nothing here: its diagnosis already does
          (D66), and a repeater outside the router says exactly that. */}
      <WifiLinkRow device={device} lab={lab} glossary={glossary} />

      {/* D47.3: the diagnosis of S22, or the question of S76, right under the state. */}
      {status?.reason ? (
        <section className="panel__section" data-block="diagnosis">
          {/* The row of S22 comes from the catalogue of the active language, never from
              `reason.text`, which is only the Spanish fallback of the domain (S38, S40).
              Since S76 the row is not free: the panel asks first and reveals on a risk, for
              the reasons that are worth asking about in the mode on screen (D41). */}
          <DiagnosisSection
            deviceId={device.id}
            diagnosis={status.reason}
            quiz={quiz}
            inLevel={inLevel}
            onQuizChange={onQuizChange}
          />
        </section>
      ) : null}

      {/* The router keeps its configuration on screen: levels 9 and 10 ask for it (D47). */}
      {device.kind === 'router' ? (
        <RouterControls
          device={device}
          lab={lab}
          dispatch={dispatch}
          glossary={glossary}
          failure={panelFailure}
        />
      ) : null}

      {/* D47.4 and D52: the connections. A client chooses the medium and then reads the
          controls of that medium; a router, a switch or the Internet node only use a cable.
          A device with neither a socket nor an address — the repeater of D67 — connects to
          nothing, so the block is not drawn for it. */}
      {hasConnections ? (
        <section className="panel__section" data-block="connections">
          <h3 className="panel__subtitle">{t('panel.connections')}</h3>
          {caps.addressable ? (
            <ClientConnections device={device} lab={lab} dispatch={dispatch} glossary={glossary} />
          ) : (
            <CableConnections lab={lab} device={device} dispatch={dispatch} glossary={glossary} />
          )}
          <PanelFailure failure={panelFailure} block="connections" />
        </section>
      ) : null}

      {/* D47.5: its address on the network, always in sight, with the mode and the manual
          fields the levels ask the student to write. */}
      {caps.addressable ? (
        <AddressSection
          device={device}
          lab={lab}
          status={status}
          dispatch={dispatch}
          glossary={glossary}
          failure={panelFailure}
        />
      ) : null}

      {/* D47.6: the MAC, the ports and the cables, folded and closed. The choice of a concrete
          socket lives here too, because the connections block only offers the first free one
          (D52). */}
      <Disclosure title={t('panel.details')} block="technical" resetKey={device.id}>
        <Row
          label={t('field.mac')}
          value={device.mac ?? '—'}
          term="mac"
          glossary={glossary}
        />
        {caps.ports.length > 0 ? <PortList lab={lab} device={device} /> : null}
        <CablePortButtons lab={lab} device={device} dispatch={dispatch} />
        <CableList lab={lab} device={device} dispatch={dispatch} />
      </Disclosure>

      {/* D47.7: sending a test packet, folded and closed. A switch cannot be an endpoint (D1),
          and neither can a repeater, which has no address to send from (D67). */}
      {canSend ? (
        <Disclosure title={t('panel.send')} block="send" resetKey={device.id}>
          <SendSection
            device={device}
            lab={lab}
            statuses={statuses}
            busy={busy}
            onSend={onSend}
            quiz={quiz}
            inLevel={inLevel}
          />
        </Disclosure>
      ) : null}

      {/* D47.8: removing the device, after the disclosures and never inside one. A device the
          level fixed keeps its place (D84): the student configures it, it is not theirs to
          throw away. */}
      {isInternet || isFixed ? null : (
        <section className="panel__section" data-block="delete">
          <button
            type="button"
            className="button button--wide"
            onClick={() => dispatch({ type: 'delete-device', id: device.id, origin: 'panel' })}
          >
            {t('action.deleteDevice')}
          </button>
          <PanelFailure failure={panelFailure} block="delete" />
        </section>
      )}

      {/* D46: the concepts of S5, folded into «Todos los conceptos». */}
      <Disclosure title={t('panel.allConcepts')} block="concepts" resetKey={device.id}>
        {conceptsFor(device).map((key) => (
          <Concept key={key} name={key} />
        ))}
      </Disclosure>
    </aside>
  );
}

/* ------------------------------------------------------------------------------------
 * The glossary of the panel (D46)
 * ---------------------------------------------------------------------------------- */

/** Which glossary a term speaks about, and how it is opened: one term at a time. */
interface Glossary {
  open: AnalogyKey | null;
  onToggle: (term: AnalogyKey) => void;
}

/** The short name of each term that carries a «?», with the article of the language (D46). */
const GLOSSARY_TERM: Partial<Record<AnalogyKey, UiKey>> = {
  ip: 'glossary.ip',
  mac: 'glossary.mac',
  dhcp: 'glossary.dhcp',
  gateway: 'glossary.gateway',
  wifi: 'glossary.wifi',
  cable: 'glossary.cable',
  band24: 'glossary.band24',
  band5: 'glossary.band5',
};

/** The id the button points at with `aria-controls`, and the explanation carries. */
function glossaryId(term: AnalogyKey): string {
  return `glossary-${term}`;
}

/**
 * The «?» next to a term with an analogy: it announces what it explains («¿Qué es la IP?»)
 * and whether the explanation is open, and a second press folds it back (D46).
 */
function GlossaryToggle({ term, glossary }: { term: AnalogyKey; glossary: Glossary }) {
  const { t, lang } = useI18n();
  const key = GLOSSARY_TERM[term];
  const name = key === undefined ? ANALOGIES[lang][term].term : t(key);
  return (
    <button
      type="button"
      className="glossary__toggle"
      aria-expanded={glossary.open === term}
      aria-controls={glossaryId(term)}
      aria-label={t('glossary.question', { term: name })}
      onClick={() => glossary.onToggle(term)}
    >
      ?
    </button>
  );
}

/**
 * The explanation and the analogy of a term, right below the row that carries the «?» (D46),
 * with the advantages and the disadvantages the entry carries (D73). It renders nothing while
 * it is closed, so a glossary nobody opened is not read either.
 */
function GlossaryPanel({ term, glossary }: { term: AnalogyKey; glossary: Glossary }) {
  const { lang } = useI18n();
  if (glossary.open !== term) return null;
  const entry = ANALOGIES[lang][term];
  return (
    <div className="glossary" id={glossaryId(term)}>
      <p className="glossary__explanation">{entry.explanation}</p>
      <p className="glossary__analogy">{entry.analogy}</p>
      <AnalogyLists entry={entry} />
    </div>
  );
}

/* ------------------------------------------------------------------------------------
 * The band and the emitter of a link (D65, D67)
 * ---------------------------------------------------------------------------------- */

/** The term of the analogy that explains one band, which is also the label of its «?» (D73). */
function bandTerm(band: WifiBand): AnalogyKey {
  return band === '5' ? 'band5' : 'band24';
}

/** The name of the key that writes a band: the canvas and the panel say the same two words. */
function bandKey(band: WifiBand): UiKey {
  return band === '5' ? 'band.5' : 'band.24';
}

/**
 * The link of a device, derived on every read (D64, D65, D67): a client shows the band and the
 * emitter it is connected through while its association and the coverage both hold, and a
 * repeater shows the band it joined the router on, or that the router does not reach it.
 *
 * Nothing is written on the device by this row: dragging it out of a circle takes the line away
 * and brings the diagnosis back, and dragging it in restores the line, with no action between.
 */
function WifiLinkRow({
  device,
  lab,
  glossary,
}: {
  device: Device;
  lab: Lab;
  glossary: Glossary;
}) {
  const { t } = useI18n();
  if (device.kind === 'repeater') {
    const uplink = repeaterUplink(lab, device);
    if (uplink === null) {
      return <p className="panel__row panel__band">{t('panel.repeaterOutside')}</p>;
    }
    const term = bandTerm(uplink.band);
    return (
      <BandRow
        text={withWalls(
          t,
          lab,
          uplink.emitterId,
          device,
          t('panel.repeaterUplink', { band: t(bandKey(uplink.band)), device: emitterName(t, lab, uplink) }),
        )}
        term={term}
        glossary={glossary}
      />
    );
  }

  // A client that is not associated has no band to show: its diagnosis says why (S95, D66).
  const link = device.wifiAssociated ? wifiLinkFor(lab, device) : null;
  if (link === null) return null;
  return (
    <BandRow
      text={withWalls(
        t,
        lab,
        link.emitterId,
        device,
        t('panel.wifiBand', { band: t(bandKey(link.band)), device: emitterName(t, lab, link) }),
      )}
      term={bandTerm(link.band)}
      glossary={glossary}
    />
  );
}

/**
 * The sentence of a band with the walls the signal goes through (D106): «Conectado por 2,4 GHz
 * al Router, a través de 2 paredes» / "Connected on 2.4 GHz to Router, through 2 walls", the
 * singular for one wall and nothing at all for none.
 *
 * The number comes from `wallsBetween`, the same geometry of D103 the reach is drawn with, so
 * the sentence of the panel and the shape of the canvas can never count different walls.
 */
function withWalls(
  t: (key: UiKey, params?: MessageParams) => string,
  lab: Lab,
  emitterId: string,
  device: Device,
  sentence: string,
): string {
  const emitter = getDevice(lab, emitterId);
  if (emitter === undefined) return sentence;
  const count = wallsBetween(emitter.position, device.position, lab.walls ?? []);
  if (count === 0) return sentence;
  return `${sentence}${t(count === 1 ? 'panel.wallsOne' : 'panel.wallsMany', { count })}`;
}

/** The name of the emitter of a link, as the student reads it on the canvas (D44). */
function emitterName(t: (key: UiKey) => string, lab: Lab, link: WifiLink): string {
  return getDevice(lab, link.emitterId)?.name ?? t('canvas.unknownDevice');
}

/**
 * One row of the panel with the band and its «?» (D73): the explanation of the band opens right
 * below the line it belongs to, like every other glossary of the panel (D46).
 */
function BandRow({
  text,
  term,
  glossary,
}: {
  text: string;
  term: AnalogyKey;
  glossary: Glossary;
}) {
  return (
    <>
      <p className="panel__row panel__band">
        <span className="panel__key">
          {text}
          <GlossaryToggle term={term} glossary={glossary} />
        </span>
      </p>
      <GlossaryPanel term={term} glossary={glossary} />
    </>
  );
}

/* ------------------------------------------------------------------------------------
 * The disclosures of the panel (D46, D47)
 * ---------------------------------------------------------------------------------- */

/**
 * A native `<details>` that starts closed and only mounts its content while it is open. The
 * native toggle is prevented and replayed in React, so what is folded is really out of the
 * document: nothing hidden is announced and nothing collapsed is searched by mistake.
 *
 * `resetKey` is the device the disclosure belongs to: another device is read from the top, so
 * opening these sections never follows the student from one panel to the next (D53).
 */
function Disclosure({
  title,
  block,
  resetKey,
  children,
}: {
  title: string;
  block: string;
  resetKey: string;
  children: ReactNode;
}) {
  const [state, setState] = useState<{ key: string; open: boolean }>({ key: resetKey, open: false });
  // D53: another device is read from the top. Adjusting the state while rendering is React's own
  // pattern for state that belongs to a prop, and it never draws the previous panel's section.
  if (state.key !== resetKey) setState({ key: resetKey, open: false });
  const open = state.key === resetKey && state.open;
  return (
    <details className="panel__details" data-block={block} open={open}>
      <summary
        className="panel__summary"
        onClick={(event) => {
          event.preventDefault();
          setState({ key: resetKey, open: !open });
        }}
      >
        {title}
      </summary>
      {open ? <div className="panel__details-body">{children}</div> : null}
    </details>
  );
}

/**
 * D51: the reason a panel action failed, written in the block of that action and nowhere else.
 * The failure travels as a code, so switching language rewrites the sentence instead of keeping
 * the one of the moment it happened.
 */
function PanelFailure({ failure, block }: { failure: PanelFailure | null; block: PanelBlock }) {
  const { t } = useI18n();
  if (failure === null || failure.block !== block) return null;
  return (
    <p className="panel__failure" role="status">
      {t(failure.code, failure.params)}
    </p>
  );
}

/* ------------------------------------------------------------------------------------
 * The blocks of the panel (D47)
 * ---------------------------------------------------------------------------------- */

/**
 * S76–S80: the reason of a failing device is not given away. While the pair `(device, code)`
 * is pending, the panel asks the student to predict it — with an optional hint — and the first
 * answer reveals the real sentence with its values, whether it was right or wrong. The feedback
 * of that moment lives here and nowhere else: coming back to the device later shows the
 * diagnosis directly, until a new reason code reopens the question (S79).
 */
function DiagnosisSection({
  deviceId,
  diagnosis,
  quiz,
  inLevel,
  onQuizChange,
}: {
  deviceId: string;
  diagnosis: Diagnosis;
  quiz: QuizGate;
  inLevel: boolean;
  onQuizChange: () => void;
}) {
  const { t, lang } = useI18n();
  /** The option this student picked for the pair on screen; `null` when it is looked at again. */
  const [picked, setPicked] = useState<DiagnosticMessageCode | null>(null);
  useEffect(() => setPicked(null), [deviceId, diagnosis.code]);

  // D41: a reason that is never asked about — the evident mistake of the free lab — renders
  // exactly as it did before this feature: the sentence, with no question and no gate write.
  if (!quizAppliesTo(diagnosis.code, inLevel)) {
    return <p className="panel__reason">{resolveDiagnosis(lang, diagnosis)}</p>;
  }

  if (quiz.isPending(deviceId, diagnosis.code)) {
    return (
      <QuizQuestion
        deviceId={deviceId}
        code={diagnosis.code}
        quiz={quiz}
        onQuizChange={onQuizChange}
        onPick={(option) => {
          quiz.reveal(deviceId, diagnosis.code);
          setPicked(option);
          onQuizChange();
        }}
      />
    );
  }

  return (
    <>
      {/* A miss hides nothing, and both feedbacks are announced: colour is never the message. */}
      {picked === null ? null : (
        <>
          <p
            className={`panel__feedback panel__feedback--${picked === diagnosis.code ? 'hit' : 'miss'}`}
            role="status"
          >
            {t(picked === diagnosis.code ? 'quiz.hit' : 'quiz.miss')}
          </p>
          <p className="panel__reveal">{t('quiz.reveal')}</p>
        </>
      )}
      <p className="panel__reason">{resolveDiagnosis(lang, diagnosis)}</p>
    </>
  );
}

/**
 * The question of S76–S78: the symptom is already on the panel, the reason is behind one risk.
 * The options are buttons whose label is their accessible name, the truth is always among them
 * and the hint is offered once per pair.
 */
function QuizQuestion({
  deviceId,
  code,
  quiz,
  onQuizChange,
  onPick,
}: {
  deviceId: string;
  code: DiagnosticMessageCode;
  quiz: QuizGate;
  onQuizChange: () => void;
  onPick: (option: DiagnosticMessageCode) => void;
}) {
  const { t } = useI18n();
  const options = quizOptions(deviceId, code);
  const hintAsked = quiz.hasHint(deviceId, code);

  return (
    <div className="quiz">
      <p className="quiz__question">{t('quiz.question')}</p>
      <ul className="quiz__options">
        {options.map((option) => (
          <li key={option}>
            <button
              type="button"
              className="button button--wide quiz__option"
              onClick={() => onPick(option)}
            >
              {t(optionKey(option))}
            </button>
          </li>
        ))}
      </ul>
      {/* One hint per pair: once asked it stays on screen and is never offered again (S78). */}
      {hintAsked ? (
        <p className="quiz__hint">{t(hintKey(code))}</p>
      ) : (
        <button
          type="button"
          className="button button--wide"
          onClick={() => {
            quiz.showHint(deviceId, code);
            onQuizChange();
          }}
        >
          {t('quiz.hintAction')}
        </button>
      )}
    </div>
  );
}

/** Concepts of S5 a device teaches, in the order they are read. */
function conceptsFor(device: Device): AnalogyKey[] {
  if (device.kind === 'router') return ['router', 'gateway', 'wan', 'lan', 'dhcp', 'subnet', 'nat'];
  if (device.kind === 'switch') return ['switch', 'lan', 'cable'];
  if (device.kind === 'internet') return ['internet', 'wan'];
  // D67: a repeater has no address of its own, so it teaches what it does and not the IP.
  if (device.kind === 'repeater') return ['repeater', 'coverage', 'wifi', 'band24', 'band5'];

  const caps = CAPABILITIES[device.kind];
  const keys: AnalogyKey[] = ['ip', 'mac', device.addressing === 'manual' ? 'manualIp' : 'dhcp', 'gateway'];
  if (caps.wifi) keys.push('wifi');
  if (caps.ports.length > 0) keys.push('cable');
  return keys;
}

function Concept({ name }: { name: AnalogyKey }) {
  const { lang } = useI18n();
  const entry = ANALOGIES[lang][name];
  return (
    <div className="concept">
      <p className="concept__term">{entry.term}</p>
      <p className="concept__explanation">{entry.explanation}</p>
      <p className="concept__analogy">{entry.analogy}</p>
    </div>
  );
}

/**
 * A label and a value, with the «?» of its term when it has one (D46): the glossary opens
 * right below the row it belongs to and not anywhere else on the panel.
 */
function Row({
  label,
  value,
  tone,
  term,
  glossary,
}: {
  label: string;
  value: string;
  tone?: 'online' | 'offline';
  term?: AnalogyKey;
  glossary?: Glossary;
}) {
  return (
    <>
      <p className="panel__row">
        <span className="panel__key">
          {label}
          {term !== undefined && glossary !== undefined ? (
            <GlossaryToggle term={term} glossary={glossary} />
          ) : null}
        </span>
        <span className={`panel__value${tone ? ` panel__value--${tone}` : ''}`}>{value}</span>
      </p>
      {term !== undefined && glossary !== undefined ? (
        <GlossaryPanel term={term} glossary={glossary} />
      ) : null}
    </>
  );
}

function NameField({ device, dispatch }: { device: Device; dispatch: Dispatch<LabAction> }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(device.name);
  useEffect(() => setDraft(device.name), [device.id, device.name]);

  function commit() {
    setDraft(device.name);
    if (draft !== device.name) dispatch({ type: 'rename-device', id: device.id, name: draft, origin: 'panel' });
  }

  return (
    <div className="field">
      <label className="field__label" htmlFor="device-name">
        {t('field.name')}
      </label>
      <input
        id="device-name"
        className="field__input"
        type="text"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          commit();
          event.currentTarget.blur();
        }}
      />
    </div>
  );
}

interface TextFieldProps {
  id: string;
  label: string;
  value: string;
  onCommit: (value: string) => void;
  type?: 'text' | 'number';
  min?: number;
  max?: number;
  /** The «?» that rides next to the field, when the label is a term with an analogy (D46). */
  term?: AnalogyKey;
  glossary?: Glossary;
}

/** Commits on blur or Enter so a half-typed address is never validated mid-word. */
function TextField({
  id,
  label,
  value,
  onCommit,
  type = 'text',
  min,
  max,
  term,
  glossary,
}: TextFieldProps) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);

  function commit() {
    const next = draft.trim();
    setDraft(value);
    if (next !== value) onCommit(next);
  }

  return (
    <>
      <div className="field">
        <label className="field__label" htmlFor={id}>
          {label}
        </label>
        <div className="field__line">
          <input
            id={id}
            className="field__input"
            type={type}
            min={min}
            max={max}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return;
              event.preventDefault();
              commit();
              event.currentTarget.blur();
            }}
          />
          {term !== undefined && glossary !== undefined ? (
            <GlossaryToggle term={term} glossary={glossary} />
          ) : null}
        </div>
      </div>
      {term !== undefined && glossary !== undefined ? (
        <GlossaryPanel term={term} glossary={glossary} />
      ) : null}
    </>
  );
}

function Toggle({
  id,
  label,
  checked,
  onChange,
  term,
  glossary,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  term?: AnalogyKey;
  glossary?: Glossary;
}) {
  return (
    <>
      <div className="toggle">
        <input
          id={id}
          className="toggle__input"
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
        />
        <label className="toggle__label" htmlFor={id}>
          {label}
        </label>
        {term !== undefined && glossary !== undefined ? (
          <GlossaryToggle term={term} glossary={glossary} />
        ) : null}
      </div>
      {term !== undefined && glossary !== undefined ? (
        <GlossaryPanel term={term} glossary={glossary} />
      ) : null}
    </>
  );
}

/** D47.4 and D52: how a client connects. One medium at a time, each with its own controls. */
type Medium = 'cable' | 'wifi';

/** True while that device already has a cable plugged into it (D52). */
function isWired(lab: Lab, deviceId: string): boolean {
  return lab.links.some((link) => link.a.deviceId === deviceId || link.b.deviceId === deviceId);
}

/**
 * The whole «¿Cómo se conecta?» of a client (D50, D52). The student chooses the medium once and
 * only the controls of that medium are on screen: the cable, with its switch and the list of
 * devices it can still be plugged into, or the single WiFi action. A phone has no cable at all.
 */
function ClientConnections({
  device,
  lab,
  dispatch,
  glossary,
}: {
  device: Device;
  lab: Lab;
  dispatch: Dispatch<LabAction>;
  glossary: Glossary;
}) {
  const { t } = useI18n();
  const caps = CAPABILITIES[device.kind];
  const media: Medium[] = [];
  if (caps.ports.length > 0) media.push('cable');
  if (caps.wifi) media.push('wifi');
  /** The medium the panel shows while the student has not chosen another one. */
  const preferred: Medium = isWired(lab, device.id)
    ? 'cable'
    : device.wifiAssociated
      ? 'wifi'
      : (media[0] ?? 'cable');
  // The choice belongs to the device whose panel is open, like the glossary of D46.
  const [choice, setChoice] = useState<{ deviceId: string; medium: Medium } | null>(null);
  const medium = choice !== null && choice.deviceId === device.id ? choice.medium : preferred;

  return (
    <>
      {device.kind === 'phone' ? (
        <p className="panel__note">{t('panel.phoneNoCable')}</p>
      ) : null}
      {media.length > 1 ? (
        <div className="choices">
          {media.map((candidate) => (
            <button
              key={candidate}
              type="button"
              className={`button choice${candidate === medium ? ' choice--on' : ''}`}
              aria-expanded={candidate === medium}
              onClick={() => setChoice({ deviceId: device.id, medium: candidate })}
            >
              {t(candidate === 'cable' ? 'panel.byCable' : 'panel.byWifi')}
            </button>
          ))}
        </div>
      ) : null}
      {medium === 'cable' ? (
        <CableConnections
          lab={lab}
          device={device}
          dispatch={dispatch}
          glossary={glossary}
          withSwitch
        />
      ) : (
        <WifiAction device={device} dispatch={dispatch} glossary={glossary} />
      )}
    </>
  );
}

/**
 * D50: the one WiFi action of a client. «Conectar por WiFi» turns the radio on if it was off and
 * joins the network in a single step of the history; «Desconectar de la WiFi» only leaves it, so
 * the radio stays on. Both answer with the reason in place when the domain refuses.
 */
function WifiAction({
  device,
  dispatch,
  glossary,
}: {
  device: Device;
  dispatch: Dispatch<LabAction>;
  glossary: Glossary;
}) {
  const { t } = useI18n();
  const joined = device.wifiAssociated;

  return (
    <>
      <div className="field__line">
        <button
          type="button"
          className="button button--wide"
          onClick={() => {
            if (joined) {
              dispatch({ type: 'associate-wifi', id: device.id, associated: false, origin: 'panel' });
              return;
            }
            dispatch({ type: 'join-wifi', id: device.id, origin: 'panel' });
          }}
        >
          {t(joined ? 'action.disconnectWifi' : 'action.connectWifi')}
        </button>
        <GlossaryToggle term="wifi" glossary={glossary} />
      </div>
      <GlossaryPanel term="wifi" glossary={glossary} />
    </>
  );
}

/**
 * D52: cabling with clicks — the switch of the cable, the row of every cable already plugged with
 * its «Desenchufar», and one button per device that still has a compatible free socket. The press
 * uses the first free socket of each side, and the choice of a concrete one lives in «Detalles
 * técnicos» (`CablePortButtons`).
 */
function CableConnections({
  lab,
  device,
  dispatch,
  glossary,
  withSwitch = false,
}: {
  lab: Lab;
  device: Device;
  dispatch: Dispatch<LabAction>;
  glossary: Glossary;
  /** The switch of the cable belongs to the clients: a router or a switch has no radio to drop. */
  withSwitch?: boolean;
}) {
  const { t, lang } = useI18n();
  const caps = CAPABILITIES[device.kind];
  const cables = cablesOf(lab, device);
  const targets = cableTargets(lab, device);
  const showSwitch = withSwitch && caps.ports.length > 0;

  return (
    <>
      {showSwitch ? (
        <Toggle
          id="device-ethernet"
          label={t('field.ethernet')}
          checked={device.ethernetEnabled}
          onChange={(enabled) =>
            dispatch({ type: 'set-ethernet', id: device.id, enabled, origin: 'panel' })
          }
          term="cable"
          glossary={glossary}
        />
      ) : null}
      {cables.map((cable) => (
        <div key={cable.link.id} className="plugged">
          <span className="plugged__text">
            {t('panel.pluggedInto', {
              device: cable.peer.name,
              port: portLabel(lang, cable.peer, cable.portId),
            })}
          </span>
          <button
            type="button"
            className="button"
            onClick={() =>
              dispatch({ type: 'disconnect-cable', linkId: cable.link.id, origin: 'panel' })
            }
          >
            {t('action.unplug')}
          </button>
        </div>
      ))}
      {targets.length === 0 ? null : (
        <>
          <p className="panel__question">{t('panel.plugInto')}</p>
          <ul className="targets">
            {targets.map((target) => (
              <li key={target.peer.id}>
                <button
                  type="button"
                  className="button button--wide cable-target"
                  aria-label={t('panel.cableTarget', {
                    device: target.peer.name,
                    sockets: freeSocketsText(t, target.peerPorts.length),
                  })}
                  onClick={() =>
                    dispatch({
                      type: 'connect-cable',
                      a: { deviceId: device.id, portId: target.localPort },
                      b: { deviceId: target.peer.id, portId: target.peerPorts[0] },
                      origin: 'panel',
                    })
                  }
                >
                  <span className="cable-target__name">{target.peer.name}</span>
                  <span className="cable-target__sockets">
                    {freeSocketsText(t, target.peerPorts.length)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="panel__note">{t('panel.plugHint')}</p>
        </>
      )}
    </>
  );
}

/** The sentence of the free sockets of a device: «1 enchufe libre» or «N enchufes libres» (D52). */
function freeSocketsText(t: (key: MessageKey, params?: MessageParams) => string, count: number): string {
  return count === 1 ? t('panel.freeSocketOne') : t('panel.freeSockets', { count });
}

/** D47.5: its address, always visible, with the mode and the manual fields of S20. */
function AddressSection({
  device,
  lab,
  status,
  dispatch,
  glossary,
  failure,
}: {
  device: Device;
  lab: Lab;
  status: DeviceStatus | undefined;
  dispatch: Dispatch<LabAction>;
  glossary: Glossary;
  failure: PanelFailure | null;
}) {
  const { t, lang } = useI18n();
  const manual = device.addressing === 'manual';

  function changeMode(mode: AddressingMode) {
    if (mode === 'dhcp') {
      dispatch({ type: 'set-addressing', id: device.id, patch: { mode: 'dhcp' }, origin: 'panel' });
      return;
    }
    dispatch({
      type: 'set-addressing',
      id: device.id,
      origin: 'panel',
      patch: {
        mode: 'manual',
        manualIp: status?.ip ?? null,
        manualGateway: status?.gateway ?? lab.router?.lanIp ?? null,
      },
    });
  }

  return (
    <section className="panel__section" data-block="address">
      <h3 className="panel__subtitle">{t('panel.address')}</h3>
      <Row label={t('field.ip')} value={status?.ip ?? '—'} term="ip" glossary={glossary} />
      <Row
        label={t('field.gateway')}
        value={status?.gateway ?? '—'}
        term="gateway"
        glossary={glossary}
      />
      <div className="field">
        <label className="field__label" htmlFor="device-addressing">
          {t('field.ipAddress')}
        </label>
        <div className="field__line">
          <select
            id="device-addressing"
            className="field__input"
            value={device.addressing}
            onChange={(event) => changeMode(event.target.value === 'manual' ? 'manual' : 'dhcp')}
          >
            <option value="dhcp">{modeLabel(lang, 'dhcp')}</option>
            <option value="manual">{modeLabel(lang, 'manual')}</option>
          </select>
          <GlossaryToggle term="dhcp" glossary={glossary} />
        </div>
      </div>
      <GlossaryPanel term="dhcp" glossary={glossary} />
      {manual ? (
        <>
          <TextField
            id="device-manual-ip"
            label={t('field.manualIp')}
            value={device.manualIp ?? ''}
            onCommit={(value) =>
              dispatch({
                type: 'set-addressing',
                id: device.id,
                origin: 'panel',
                patch: {
                  mode: 'manual',
                  manualIp: value === '' ? null : value,
                  manualGateway: device.manualGateway,
                },
              })
            }
          />
          <TextField
            id="device-manual-gateway"
            label={t('field.gateway')}
            value={device.manualGateway ?? ''}
            onCommit={(value) =>
              dispatch({
                type: 'set-addressing',
                id: device.id,
                origin: 'panel',
                patch: {
                  mode: 'manual',
                  manualIp: device.manualIp,
                  manualGateway: value === '' ? null : value,
                },
              })
            }
          />
        </>
      ) : null}
      <PanelFailure failure={failure} block="address" />
    </section>
  );
}

/** The router keeps its LAN address, its DHCP range and its WiFi on screen (D47). */
function RouterControls({
  device,
  lab,
  dispatch,
  glossary,
  failure,
}: {
  device: Device;
  lab: Lab;
  dispatch: Dispatch<LabAction>;
  glossary: Glossary;
  failure: PanelFailure | null;
}) {
  const { t } = useI18n();
  const router = lab.router;
  if (!router) return null;

  return (
    <section className="panel__section" data-block="configuration">
      <h3 className="panel__subtitle">{t('panel.configuration')}</h3>
      <Toggle
        id="router-wifi"
        label={t('field.wifi')}
        checked={device.wifiEnabled}
        onChange={(enabled) =>
          dispatch({ type: 'set-wifi', id: device.id, enabled, origin: 'panel' })
        }
        term="wifi"
        glossary={glossary}
      />
      <TextField
        id="router-lan-ip"
        label={t('field.routerLanIp')}
        value={router.lanIp}
        onCommit={(ip) => dispatch({ type: 'set-router-ip', ip, origin: 'panel' })}
      />
      <p className="panel__static">
        <span className="panel__key">{t('field.wanAddress')}</span>
        <span className="panel__value">{router.wanIp ?? t('field.noConnection')}</span>
      </p>
      <TextField
        id="router-dhcp-start"
        label={t('field.dhcpStart')}
        type="number"
        min={2}
        max={254}
        value={String(router.dhcpStart)}
        term="dhcp"
        glossary={glossary}
        onCommit={(value) => {
          const start = Number.parseInt(value, 10);
          // An empty field must not reach the domain as 0: it would answer with the
          // subnet error instead of reverting, so the field simply keeps its value.
          if (!Number.isInteger(start)) return;
          dispatch({ type: 'set-dhcp-range', start, end: router.dhcpEnd, origin: 'panel' });
        }}
      />
      <TextField
        id="router-dhcp-end"
        label={t('field.dhcpEnd')}
        type="number"
        min={2}
        max={254}
        value={String(router.dhcpEnd)}
        onCommit={(value) => {
          const end = Number.parseInt(value, 10);
          if (!Number.isInteger(end)) return;
          dispatch({ type: 'set-dhcp-range', start: router.dhcpStart, end, origin: 'panel' });
        }}
      />
      <PanelFailure failure={failure} block="configuration" />
    </section>
  );
}

function PortList({ lab, device }: { lab: Lab; device: Device }) {
  const { t, lang } = useI18n();
  return (
    <section className="panel__section">
      <h3 className="panel__subtitle">{t('panel.ports')}</h3>
      <ul className="ports">
        {portsOf(device).map((portId) => {
          const peer = occupantOf(lab, device.id, portId);
          return (
            <li key={portId} className="ports__row">
              <span className="ports__name">{portLabel(lang, device, portId)}</span>
              <span className="ports__state">
                {peer ? t('port.occupied', { device: peer.name }) : t('port.free')}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

interface CableTarget {
  peer: Device;
  /** The socket of this device the press would use: the first free one, or the WAN of the pair. */
  localPort: string;
  /** The sockets of the peer a cable could still take, first one first (D52). */
  peerPorts: string[];
}

/**
 * Cable choices of S12/S13, grouped by device: only free sockets of compatible devices, never a
 * phone. Each entry is one device the student can plug into, with every socket of it still free,
 * so the connections block can say «N enchufes libres» and «Detalles técnicos» can still offer
 * one button per concrete socket (D52).
 */
function cableTargets(lab: Lab, device: Device): CableTarget[] {
  const free = availablePorts(lab, device.id);
  if (free.length === 0) return [];
  const targets: CableTarget[] = [];

  for (const peer of lab.devices) {
    if (peer.id === device.id || peer.kind === 'phone') continue;
    const peerFree = availablePorts(lab, peer.id);
    const internetPair = peer.kind === 'internet' || device.kind === 'internet';

    if (internetPair) {
      // The WAN pair only exists between the router and the Internet node (S21, S27).
      const routerSide = peer.kind === 'internet' ? device.kind === 'router' : peer.kind === 'router';
      if (!routerSide || !free.includes('wan') || !peerFree.includes('wan')) continue;
      targets.push({ peer, localPort: 'wan', peerPorts: ['wan'] });
      continue;
    }

    const localPort = free.find((portId) => portId !== 'wan');
    if (!localPort) continue;
    const peerPorts = peerFree.filter((candidate) => candidate !== 'wan');
    if (peerPorts.length === 0) continue;
    targets.push({ peer, localPort, peerPorts });
  }

  return targets;
}

interface Cable {
  link: Link;
  /** The device at the other end of the cable, which the panel names. */
  peer: Device;
  /** Its socket, which the panel names in the language on screen: «LAN 1», «WAN» (D52). */
  portId: string;
}

/** Every cable plugged into that device, with the name and the socket of the other end. */
function cablesOf(lab: Lab, device: Device): Cable[] {
  const cables: Cable[] = [];
  for (const link of lab.links) {
    if (link.a.deviceId !== device.id && link.b.deviceId !== device.id) continue;
    const other = link.a.deviceId === device.id ? link.b : link.a;
    const peer = getDevice(lab, other.deviceId);
    if (peer === undefined) continue;
    cables.push({ link, peer, portId: other.portId });
  }
  return cables;
}

/**
 * The choice of a concrete socket, moved into «Detalles técnicos» (D52): one button per socket of
 * the device at the other end, so a student who needs LAN 3 and not LAN 1 still has it.
 */
function CablePortButtons({
  lab,
  device,
  dispatch,
}: {
  lab: Lab;
  device: Device;
  dispatch: Dispatch<LabAction>;
}) {
  const { t, lang } = useI18n();
  const targets = cableTargets(lab, device);
  if (targets.length === 0) return null;

  return (
    <section className="panel__section">
      <h3 className="panel__subtitle">{t('panel.connectByCable')}</h3>
      {targets.map((target) => (
        <div key={target.peer.id} className="cable-group">
          <p className="cable-group__title">{target.peer.name}</p>
          <ul className="cable-group__list">
            {target.peerPorts.map((portId) => (
              <li key={`${target.peer.id}-${portId}`}>
                <button
                  type="button"
                  className="button button--wide"
                  onClick={() =>
                    dispatch({
                      type: 'connect-cable',
                      a: { deviceId: device.id, portId: target.localPort },
                      b: { deviceId: target.peer.id, portId },
                      origin: 'panel',
                    })
                  }
                >
                  {portLabel(lang, target.peer, portId)}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

function CableList({
  lab,
  device,
  dispatch,
}: {
  lab: Lab;
  device: Device;
  dispatch: Dispatch<LabAction>;
}) {
  const { t, lang } = useI18n();
  const links = lab.links.filter(
    (link) => link.a.deviceId === device.id || link.b.deviceId === device.id,
  );
  if (links.length === 0) return null;

  return (
    <section className="panel__section">
      <h3 className="panel__subtitle">{t('panel.cables')}</h3>
      <ul className="cables">
        {links.map((link) => {
          const mine = link.a.deviceId === device.id ? link.a : link.b;
          const other = link.a.deviceId === device.id ? link.b : link.a;
          const peer = getDevice(lab, other.deviceId);
          if (!peer) return null;
          return (
            <li key={link.id} className="cables__row">
              <span className="cables__text">
                {portLabel(lang, device, mine.portId)} — {peer.name}
              </span>
              <button
                type="button"
                className="button"
                onClick={() =>
                  dispatch({ type: 'disconnect-cable', linkId: link.id, origin: 'panel' })
                }
              >
                {t('action.disconnect')}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

interface SendTarget {
  id: string;
  label: string;
}

interface SendSectionProps {
  device: Device;
  lab: Lab;
  statuses: Record<string, DeviceStatus>;
  busy: boolean;
  onSend: (fromId: string, toId: string) => SendProblem | null;
  quiz: QuizGate;
  /** True while a level is being played: there every reason opens the quiz (D41). */
  inLevel: boolean;
}

/**
 * S23 destination list: every device of another kind, never the origin itself, and the
 * Internet node always listed last under its own name.
 */
function sendTargets(
  lab: Lab,
  origin: Device,
  statuses: Record<string, DeviceStatus>,
  lang: Lang,
  internetName: string,
): SendTarget[] {
  const targets = lab.devices
    .filter(
      (candidate) =>
        candidate.id !== origin.id &&
        candidate.kind !== 'internet' &&
        candidate.kind !== 'switch' &&
        // D67: a repeater has no address, so a packet cannot be sent to it nor from it.
        candidate.kind !== 'repeater',
    )
    .map((candidate) => ({
      id: candidate.id,
      label: deviceLabel(lang, candidate, statuses[candidate.id]),
    }));

  const internet = lab.devices.find((candidate) => candidate.kind === 'internet');
  if (internet && origin.kind !== 'internet') targets.push({ id: internet.id, label: internetName });
  return targets;
}

/**
 * The name of the device that blocks the packet while its reason is still hidden, or `null`
 * when there is nothing to hide: the send result must not print a reason nobody revealed yet
 * (S76, D41), so it names the culprit and sends the student to the quiz of its panel. In the
 * free lab an evident reason is not hidden and is printed as it always was.
 */
function pendingBlockerName(problem: SendProblem, quiz: QuizGate, inLevel: boolean): string | null {
  const blocker = problem.blocker;
  if (blocker === undefined) return null;
  return reasonHidden(quiz, blocker.id, blocker.code, inLevel) ? blocker.name : null;
}

/** Send control of S23: choose a destination, launch the round trip, or say why it cannot go. */
function SendSection({ device, lab, statuses, busy, onSend, quiz, inLevel }: SendSectionProps) {
  const { t, lang } = useI18n();
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [failure, setFailure] = useState<{ originId: string; problem: SendProblem } | null>(null);
  const targets = sendTargets(lab, device, statuses, lang, t('kind.internet'));
  const destination = targets.find((target) => target.id === chosenId) ?? targets[0];
  /** The refusal on screen, while it belongs to the device whose panel is open. */
  const refusal = failure !== null && failure.originId === device.id ? failure.problem : null;
  const hiddenBlocker = refusal === null ? null : pendingBlockerName(refusal, quiz, inLevel);

  // Any change in the lab can open a route, so a previous refusal is never left on screen.
  useEffect(() => setFailure(null), [lab]);

  function send() {
    if (!destination) return;
    const problem = onSend(device.id, destination.id);
    setFailure(problem === null ? null : { originId: device.id, problem });
  }

  if (!destination) {
    return <p className="panel__note">{t('panel.noTargets')}</p>;
  }

  return (
    <>
      <div className="field">
        <label className="field__label" htmlFor="send-destination">
          {t('field.destination')}
        </label>
        <select
          id="send-destination"
          className="field__input"
          value={destination.id}
          disabled={busy}
          onChange={(event) => {
            setChosenId(event.target.value);
            setFailure(null);
          }}
        >
          {targets.map((target) => (
            <option key={target.id} value={target.id}>
              {target.label}
            </option>
          ))}
        </select>
      </div>
      <button type="button" className="button button--wide" disabled={busy} onClick={send}>
        {t('action.send')}
      </button>
      {/* The reason of a pending pair is not printed here either (S76): the result names the
          device that blocks the packet and points at the quiz of its panel. */}
      {refusal === null ? null : (
        <p className="panel__reason">
          {hiddenBlocker === null
            ? t(refusal.key, refusal.params)
            : t('quiz.blockedSend', { name: hiddenBlocker })}
        </p>
      )}
    </>
  );
}

function occupantOf(lab: Lab, deviceId: string, portId: string): Device | undefined {
  const link = lab.links.find(
    (candidate) =>
      (candidate.a.deviceId === deviceId && candidate.a.portId === portId) ||
      (candidate.b.deviceId === deviceId && candidate.b.portId === portId),
  );
  if (!link) return undefined;
  const mine = link.a.deviceId === deviceId && link.a.portId === portId ? link.a : link.b;
  const peerRef = mine === link.a ? link.b : link.a;
  return getDevice(lab, peerRef.deviceId);
}
