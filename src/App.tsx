import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import type { CaseData } from './domain/case';
import { computeStatus } from './domain/diagnostics';
import { createExampleLab } from './domain/example';
import { getDevice } from './domain/lab';
import { emptyHouseLab, levelsIn, lockedDeviceIds, type Level, type Stars } from './domain/levels';
import { findHops } from './domain/path';
import { LanguageProvider, useI18n } from './i18n/LanguageProvider';
import { deviceNames, resolveStoredMessage, translate } from './i18n';
import type { NoticeMessageCode } from './i18n/types';
import type { Travel } from './ui/animation';
import { caseFailureText } from './ui/caseMessage';
import { CasePanel } from './ui/components/CasePanel';
import { DictionaryDialog } from './ui/components/DictionaryDialog';
import { ExportDialog } from './ui/components/ExportDialog';
import { SubmitDialog } from './ui/components/SubmitDialog';
import { isReceivedMission } from './ui/caseStorage';
import { GoalsPanel } from './ui/components/GoalsPanel';
import { ImportDialog } from './ui/components/ImportDialog';
import { LevelsDialog } from './ui/components/LevelsDialog';
import { MissionPanel } from './ui/components/MissionPanel';
import { DesignProjectDialog } from './ui/components/DesignProjectDialog';
import { MoreOptionsMenu } from './ui/components/MoreOptionsMenu';
import { PrintSheet } from './ui/components/PrintSheet';
import { WelcomeDialog, firstLevelIn } from './ui/components/WelcomeDialog';
import { DevicePalette } from './ui/components/DevicePalette';
import { DevicePanel, type SendProblem } from './ui/components/DevicePanel';
import { LabCanvas } from './ui/components/LabCanvas';
import { LanguageSwitch } from './ui/components/LanguageSwitch';
import { floorPlanOf } from './ui/floorPlans';
import { initialLabState, labReducer, labStateWith, type LabState } from './ui/labReducer';
import { needsReplaceConfirmation } from './ui/labComparison';
import { withRoomName } from './ui/roomNames';
import {
  loadLevelProgress,
  saveLevelProgress,
  withBestStars,
  withLastLevel,
  withLevelCompleted,
  type LevelProgress,
} from './ui/levelProgress';
import { makeQuizGate, reasonHidden } from './ui/quiz';
import { clearFragment, readCaseFromHash, type StartupCase } from './ui/startup';
import { clearLab, loadLab, loadStartupLab, saveLab } from './ui/storage';
import { EMPTY_STORED_CASE, useStoredCase } from './ui/useStoredCase';
import { markWelcomeSeen, shouldShowWelcome } from './ui/welcome';

/**
 * The stored lab of S31 when it is still valid, the empty start of S24 otherwise.
 *
 * A house saved before the sockets opens with its rooms, its sockets and the cables the rule of
 * D120 allows (S135, D127). When the upgrade had to remove one of them, the banner of the canvas
 * says how many, once: it is the message of the load, so it travels in `message` and `messageCode`
 * as every other sentence of the banner does (S38), with the Spanish text as the fallback the
 * reducer keeps. The lab itself was already written back by the load, so a reload says nothing.
 *
 * A link that carries a case decides first (S58, D31): while it is pending the stored lab is only
 * read, never upgraded, rewritten or announced — the student may still accept the case, and a
 * declined case leaves the house to be upgraded, with its notice, the next time it opens.
 */
function initialState(): LabState {
  if (typeof window !== 'undefined' && readCaseFromHash(window.location.hash) !== null) {
    const kept = loadLab();
    return kept === null ? initialLabState() : labStateWith(kept);
  }

  const stored = loadStartupLab();
  if (stored === null) return initialLabState();

  const opened = labStateWith(stored.lab);
  if (stored.removedCables === 0) return opened;

  const code: NoticeMessageCode =
    stored.removedCables === 1 ? 'banner.cablesRemovedOne' : 'banner.cablesRemovedMany';
  const params = { count: stored.removedCables };
  return {
    ...opened,
    message: translate('es', code, params),
    messageCode: code,
    messageParams: params,
  };
}

/**
 * The level after this one by `order`, or `null` on the last (S69). The order of S67 is a
 * suggestion for the walk, so "next level" is nothing more than the next number.
 */
function nextLevelOf(level: Level, levels: Level[]): Level | null {
  const ordered = [...levels].sort((a, b) => a.order - b.order);
  const index = ordered.findIndex((candidate) => candidate.id === level.id);
  return index === -1 ? null : (ordered[index + 1] ?? null);
}

/** No device locked at all (D84): the free editor, and a case without a mission (D132). */
const NO_LOCKS: readonly string[] = [];

/**
 * True while the keystroke belongs to a text field: an input, a textarea or anything being
 * edited in place (S82). There the browser's own undo owns Ctrl+Z, as in any other app, so
 * the shortcut of the lab stays out of the way.
 */
function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
}

/**
 * The app and the language provider that owns it, so every string below is resolved in
 * the active language (S36, S38). The provider is mounted inside `App` and not around the
 * whole tree by the caller: the app is the only entry point.
 */
export function App() {
  return (
    <LanguageProvider>
      <NetLab />
    </LanguageProvider>
  );
}

/** Three zones and nothing else (S26): palette, canvas and the selected device panel. */
function NetLab() {
  const { t, lang } = useI18n();
  const [state, dispatch] = useReducer(labReducer, null, initialState);
  const [travel, setTravel] = useState<Travel | null>(null);
  /**
   * The case of the lab on screen, if any: its brief, its mission and the devices it handed over.
   * It has its own key and survives a reload (D32, D130).
   */
  const [storedCase, setStoredCase] = useStoredCase(state.lab);
  /** The export dialog of S50 is open: a native `<dialog>`, so no library and no portal (S63). */
  const [exportOpen, setExportOpen] = useState(false);
  /** D142: the dialog a student hands a received mission in with. */
  const [submitOpen, setSubmitOpen] = useState(false);
  /** D148 and D149: the statement sheet is mounted when the student asks to print it. */
  const [printRequest, setPrintRequest] = useState(0);
  /** The import dialog of S53 opens on the lab on screen, which it may replace (S55, S56). */
  const [importOpen, setImportOpen] = useState(false);
  /** What a `#c=` link carried when the app started, and why it was refused when it was (S58). */
  const [boot, setBoot] = useState<StartupCase | null>(null);
  /** The level selector of S68, on top of whatever lab is on screen. */
  const [levelsOpen, setLevelsOpen] = useState(false);
  /** The dictionary of the menu (D57): a dialog of its own, over whatever is on screen. */
  const [dictionaryOpen, setDictionaryOpen] = useState(false);
  /** D143: the dialog that starts a free project from one of the five houses. */
  const [designOpen, setDesignOpen] = useState(false);
  /**
   * The welcome of the first visit (D55). It is decided here and only here: the stored flag
   * and the case link are read before the hash is cleared, so a `#c=` link never opens it and
   * a first visit always does. From then on the parent owns it, as it owns every dialog.
   */
  const [welcomeOpen, setWelcomeOpen] = useState(() => shouldShowWelcome(window.location.hash));
  /** The progress of S66: `superados` and `ultimo`, in this browser and nowhere else. */
  const [progress, setProgress] = useState<LevelProgress>(loadLevelProgress);
  /**
   * The level being played, if any. It is app-local state and never part of the lab: the lab
   * of a level is a plain `Lab` and stays a plain `Lab` (S70).
   */
  const [activeLevelId, setActiveLevelId] = useState<string | null>(null);
  /** Device being dragged on the canvas: the palette turns into the trash zone (S11). */
  const [draggingId, setDraggingId] = useState<string | null>(null);
  /**
   * D100: how many labs have been put on screen. The canvas reads it to go back to «Ajustar»
   * whenever it changes — a level, the example, an import, an emptied lab — and to keep the
   * scale the student chose on undo and redo, which walk the same lab.
   */
  const [zoomResetKey, setZoomResetKey] = useState(0);
  /**
   * The reveal gate of the socratic diagnosis (S76, S79). It is created once per session and
   * lives only in memory: the classroom computers are frozen, so nothing here is stored (D38).
   */
  const [quiz] = useState(makeQuizGate);
  /** Bumped whenever the gate changes, so the panel and the send result read it again. */
  const [, setQuizRevision] = useState(0);
  const refreshQuiz = useCallback(() => setQuizRevision((revision) => revision + 1), []);
  const statuses = useMemo(() => computeStatus(state.lab), [state.lab]);
  const hasDevices = state.lab.devices.some((device) => device.kind !== 'internet');
  /**
   * The ten levels in the language on screen (D44): the labs of the levels are built with the
   * names of that language, and switching language only builds the other set. The list is
   * cached per language in the domain, so this is not a new build on every render.
   */
  const levels = levelsIn(deviceNames(lang));
  const activeLevel =
    activeLevelId === null
      ? null
      : (levels.find((level) => level.id === activeLevelId) ?? null);
  const followingLevel = activeLevel === null ? null : nextLevelOf(activeLevel, levels);
  /**
   * True while a level is being played: the lab on screen was handed over broken on purpose,
   * so every reason is a planted fault and opens the quiz (D41).
   */
  const inLevel = activeLevel !== null;
  /**
   * D84, D85 and D132: what the level on screen — or the mission of the case — fixes and what it
   * draws behind the devices. Both are derived from the level or the mission and neither enters the
   * lab, so the save format and the case payload are untouched. Outside a project level and outside
   * a mission the list is empty and there is no plan at all.
   */
  const lockedIds =
    activeLevel !== null ? lockedDeviceIds(activeLevel) : (storedCase.mission?.lockedIds ?? NO_LOCKS);
  // D144: the active level's plan first, then the plan that travels with the lab.
  const planId = activeLevel !== null ? activeLevel.id : state.lab.plan;
  const floorPlan = planId === undefined ? undefined : floorPlanOf(planId);
  /**
   * D149: the menu offers «Enunciado en PDF» with any of the 22 levels open, or a case with a title
   * or a mission; in the free lab without one it stays disabled.
   */
  const caseHasTitle = storedCase.meta !== null && storedCase.meta.titulo.trim() !== '';
  const canPrintStatement = activeLevel !== null || caseHasTitle || storedCase.mission !== null;
  // The animation state lives here and never enters the reducer (S23).
  const busy = travel !== null;

  // Only the lab is stored, and never while an animation runs (S23, S31). The language has
  // its own key, so emptying the lab never resets it (D23).
  useEffect(() => {
    if (busy) return;
    if (hasDevices) saveLab(state.lab);
    else clearLab();
  }, [state.lab, busy, hasDevices]);

  // A link that carries a case opens it before anything else, and the fragment goes in the same
  // breath: a reload must never import again, not even after a failure (S58). With work on
  // screen the student is asked first, so a link cannot wipe their lab by accident (D31).
  // Mount only: the lab worth comparing against is the one that was just restored from storage.
  useEffect(() => {
    const startup = readCaseFromHash(window.location.hash);
    if (startup === null) return;

    clearFragment(window.history, window.location);

    if (startup.data === null) {
      setBoot(startup);
      return;
    }
    if (needsReplaceConfirmation(state.lab) && !window.confirm(t('import.confirmReplace'))) return;

    dispatch({ type: 'load', lab: startup.data.lab });
    openCase(startup.data);
    resetCanvasZoom();
  }, []);

  // D148: the sheet is already in the document when this effect runs, so `window.print` opens the
  // browser dialog over the prepared statement.
  useEffect(() => {
    if (printRequest === 0) return;
    window.print();
  }, [printRequest]);

  /**
   * The case of a lab that has just been put on screen: its brief, its mission and the devices it
   * handed over. The list of ids is read from the lab as it arrives — the ids the codec derived for
   * it (S61) — and it is what the material cap of the mission counts against (D129, D132).
   */
  function openCase(data: CaseData): void {
    setStoredCase({
      meta: data.meta,
      mission: data.mission,
      startingIds: data.lab.devices.map((device) => device.id),
      // S144 and D141: a link and a file are the only doors of this function, so the case they
      // bring is received — which is what turns sharing a mission into handing it in.
      origin: 'received',
      submission: data.submission,
    });
  }

  /** D141: «Editar como misión nueva» — the case becomes the teacher's own and opens the editor. */
  function editAsMission(): void {
    setStoredCase({ ...storedCase, origin: 'own', submission: null });
    setExportOpen(true);
  }

  /** D141: a received mission is handed in; any other case is shared as before. */
  const receivedMission = isReceivedMission(storedCase);

  /**
   * D100: every door that puts a new lab on screen tells the canvas, which goes back to
   * «Ajustar». Undo and redo are not doors: they walk the history of the lab on screen.
   */
  function resetCanvasZoom(): void {
    setZoomResetKey((count) => count + 1);
  }

  const endTravel = useCallback(() => setTravel(null), []);

  // Undo and redo are the two actions of the history (S81), shared by the header buttons and
  // by the shortcuts so the keyboard and the pointer never drift apart (S83). They are inert
  // while a packet is in flight, like every other control that changes the lab.
  const undoLab = useCallback(() => {
    if (busy) return;
    dispatch({ type: 'undo' });
  }, [busy]);

  const redoLab = useCallback(() => {
    if (busy) return;
    dispatch({ type: 'redo' });
  }, [busy]);

  // The classic shortcuts of S82, heard on the window. A text field keeps its own undo: the
  // student editing a name is undoing what they typed, not what the lab did. Command stands
  // in for Control on a Mac keyboard; the named combinations are the only ones accepted.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTextEntry(event.target) || event.altKey) return;
      const key = event.key.toLowerCase();

      if (key === 'z' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        if (event.shiftKey) redoLab();
        else undoLab();
        return;
      }
      if (key === 'y' && event.ctrlKey && !event.metaKey && !event.shiftKey) {
        event.preventDefault();
        redoLab();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undoLab, redoLab]);

  /**
   * Starts the round trip of S23, or answers with the reason why there is no route. The
   * reason travels as a catalogue key, never as a sentence, so the panel writes it in the
   * language on screen.
   */
  const startTravel = useCallback(
    (fromId: string, toId: string): SendProblem | null => {
      const hops = findHops(state.lab, fromId, toId);
      if (hops === null) {
        // No route: the reason of the device that blocks it, never a silent failure.
        const reason = statuses[fromId]?.reason;
        if (reason) {
          const { code, params } = reason;
          // The sentence is only printed once the reason of that device is not hidden; until
          // then the result names the device and points at its quiz (S76). Which reasons are
          // hidden depends on the mode on screen (D41), in one place: `reasonHidden`.
          const hidden = reasonHidden(quiz, fromId, code, inLevel);
          return {
            key: code,
            params,
            ...(hidden
              ? { blocker: { id: fromId, name: getDevice(state.lab, fromId)?.name ?? t('canvas.unknownDevice'), code } }
              : {}),
          };
        }
        return {
          key: 'send.noRoute',
          params: { name: getDevice(state.lab, toId)?.name ?? t('send.unknownDestination') },
        };
      }
      setTravel({ from: fromId, to: toId, hops });
      return null;
    },
    [state.lab, statuses, t, quiz, inLevel],
  );

  /**
   * Hands the screen back to the free editor (S70). Any door that puts on screen a lab that
   * is not a level of the walk — the example, an imported case, an emptied lab — ends the
   * level being played: its goals no longer describe what the student is looking at, and the
   * panel would keep asking for something that is no longer the lesson.
   */
  function leaveLevel(): void {
    setActiveLevelId(null);
  }

  function resetLab() {
    if (hasDevices && !window.confirm(t('confirm.clearLab'))) return;
    dispatch({ type: 'reset' });
    clearLab();
    setTravel(null);
    leaveLevel();
    resetCanvasZoom();
  }

  /** Loads the preconfigured example of S24, asking first when that would throw work away. */
  function loadExample() {
    if (hasDevices && !window.confirm(t('confirm.loadExample'))) return;
    // The example is born with the names of the language on screen (D44).
    dispatch({ type: 'load', lab: createExampleLab(deviceNames(lang)) });
    setTravel(null);
    leaveLevel();
    resetCanvasZoom();
  }

  /** D143: loads the empty house of a free project; the dialog already asked when it had to. */
  function designProject(level: Level): void {
    dispatch({ type: 'load', lab: emptyHouseLab(level) });
    setTravel(null);
    leaveLevel();
    setDesignOpen(false);
    setStoredCase(EMPTY_STORED_CASE);
    resetCanvasZoom();
  }

  /**
   * Stores the progress of S66 and keeps the state on screen in step. The two writes of the
   * spec go through here, and the completion is reported once by the panel, so nothing is
   * saved again on every render.
   */
  function remember(next: LevelProgress): void {
    setProgress(next);
    saveLevelProgress(next);
  }

  /**
   * Enters a level: its initial lab is copied in through the same door as an imported case
   * (S68), so a level is a plain lab that can be edited, exported and stored as any other
   * (S70). The selector asked first when there was work to lose; the parent only loads.
   *
   * The case of the lab on screen goes with the lab it described: the panel of that case
   * disappears, its key is cleared and a case exported from inside the level starts empty
   * instead of carrying the title of a document the student is no longer working on
   * (S50, D32, R3-002).
   */
  function enterLevel(level: Level): void {
    dispatch({ type: 'load', lab: structuredClone(level.startLab) });
    setTravel(null);
    setActiveLevelId(level.id);
    setLevelsOpen(false);
    setStoredCase(EMPTY_STORED_CASE);
    remember(withLastLevel(progress, level.id));
    resetCanvasZoom();
  }

  /** Marks a level as completed the first time the panel reports it (S69). */
  function completeLevel(levelId: string): void {
    remember(withLevelCompleted(progress, levelId));
  }

  /**
   * Keeps the best rating a project has ever earned (S112, D94). The panel reports it when the lab
   * on screen beats the stored mark, and only for the houses: a classic level has no stars (D89).
   */
  function recordBestStars(levelId: string, stars: Stars): void {
    remember(withBestStars(progress, levelId, stars));
  }

  /**
   * Any way of closing the welcome — its three doors and the Escape — remembers that it was
   * seen (D55). It lives here so no door can forget it.
   */
  function closeWelcome(): void {
    setWelcomeOpen(false);
    markWelcomeSeen();
  }

  /**
   * «Empezar el nivel 1» (D55): the first level of the walk, through the same door as the
   * selector (S68) and with the question it already asks. The welcome is only closed once the
   * level is really entered, so a decline leaves the student where they were reading.
   */
  function startFirstLevel(): void {
    if (needsReplaceConfirmation(state.lab) && !window.confirm(t('import.confirmReplace'))) return;
    const first = firstLevelIn(lang);
    closeWelcome();
    enterLevel(first);
  }

  return (
    <div className="app">
      <header className="app__header">
        <h1 className="app__title">{t('app.title')}</h1>
        <div className="app__actions">
          {/* The bar of the artboard 05 (D56): one primary action — the challenges — the
              history of the lab next to it, and every other gesture behind «Más opciones». */}
          <div className="app__group" role="group" aria-label={t('header.labGroup')}>
            <button
              type="button"
              className="button button--primary"
              disabled={busy}
              onClick={() => setLevelsOpen(true)}
            >
              {t('levels.action')}
            </button>
            {/* The history of the lab on screen (S83): the same two actions as the shortcuts.
                Off — visible but dim — while their stack is empty, because there is nothing
                to walk in that direction. */}
            <button
              type="button"
              className="button"
              disabled={busy || state.past.length === 0}
              aria-keyshortcuts="Control+Z"
              onClick={undoLab}
            >
              {t('action.undo')}
            </button>
            <button
              type="button"
              className="button"
              disabled={busy || state.future.length === 0}
              aria-keyshortcuts="Control+Y"
              onClick={redoLab}
            >
              {t('action.redo')}
            </button>
          </div>
          {/* The six options of D56 in one accessible menu: their actions, their questions
              and their dialogs are the ones of the bar before this change. */}
          <MoreOptionsMenu
            busy={busy}
            onDictionary={() => setDictionaryOpen(true)}
            onHowItWorks={() => setWelcomeOpen(true)}
            onLoadExample={loadExample}
            onDesignProject={() => setDesignOpen(true)}
            onClearLab={resetLab}
            onImportCase={() => setImportOpen(true)}
            onShareCase={() => (receivedMission ? setSubmitOpen(true) : setExportOpen(true))}
            onEditAsMission={receivedMission ? editAsMission : undefined}
            onPrintSheet={() => setPrintRequest((count) => count + 1)}
            printSheetDisabled={!canPrintStatement}
          />
          <LanguageSwitch />
        </div>
      </header>

      {state.message !== null ? (
        <div className="banner" role="status">
          {/* The reducer keeps the Spanish fallback of the failure; the catalogue writes it
              again in the active language (S38, S40). D120: a refusal carries the id of a room,
              which becomes its name here, before the sentence is written. */}
          <p className="banner__text">
            {state.messageCode
              ? t(
                  state.messageCode,
                  withRoomName(t, activeLevel?.id ?? null, state.messageParams, state.lab.plan ?? null),
                )
              : resolveStoredMessage(lang, state.message)}
          </p>
          <button
            type="button"
            className="button"
            onClick={() => dispatch({ type: 'dismiss-message' })}
          >
            {t('banner.dismiss')}
          </button>
        </div>
      ) : null}

      {/* A link that could not be read leaves a sentence, not a blank screen: the fragment is
          already gone, so this banner is the only trace of what happened (S58). */}
      {boot !== null && boot.failure !== null ? (
        <div className="banner" role="alert">
          <p className="banner__text">{caseFailureText(t, boot.failure)}</p>
          <button type="button" className="button" onClick={() => setBoot(null)}>
            {t('banner.dismiss')}
          </button>
        </div>
      ) : null}

      {storedCase.mission === null ? (
        // A case with no mission is the case of today: its brief alone (S141).
        storedCase.meta === null ? null : <CasePanel meta={storedCase.meta} />
      ) : (
        // S140 and D132: the mission of the case on screen, above the canvas like the band of a
        // level, with its brief, its goals, its design and its cap of material.
        <MissionPanel
          meta={storedCase.meta}
          mission={storedCase.mission}
          lab={state.lab}
          startingIds={storedCase.startingIds}
          submission={storedCase.submission ?? null}
        />
      )}

      {/* The live goals of the level on screen (S69): the panel appears only while a level is
          active, and the free editor below is untouched either way (S70). */}
      {activeLevel === null ? null : (
        <GoalsPanel
          level={activeLevel}
          lab={state.lab}
          progress={progress}
          onNext={followingLevel === null ? null : () => enterLevel(followingLevel)}
          onBackToLevels={() => setLevelsOpen(true)}
          onCompleted={completeLevel}
          onStars={recordBestStars}
        />
      )}

      {/* Sharing the case is what fills the panel above: the case it reports back is stored
          and shown (D32, T5) and comes back prefilled the next time the dialog opens. Since D133
          the case carries its mission too, and the teacher's own app keeps the one it just
          exported: the devices of the lab on screen are what its stars count as handed over. */}
      <ExportDialog
        open={exportOpen}
        lab={state.lab}
        levelId={activeLevel?.id ?? null}
        initialMeta={storedCase.meta}
        initialMission={storedCase.mission}
        onClose={() => setExportOpen(false)}
        onExported={(meta, mission) =>
          setStoredCase({
            meta,
            mission,
            startingIds: state.lab.devices.map((device) => device.id),
          })
        }
      />

      {/* S145 and D142: handing a received mission in — the mission travels as it arrived, so the
          dialog has no field of it; the name of the student is stored with the case. */}
      {storedCase.mission === null ? null : (
        <SubmitDialog
          open={submitOpen}
          lab={state.lab}
          meta={storedCase.meta}
          mission={storedCase.mission}
          startingIds={storedCase.startingIds}
          initialStudent={storedCase.submission?.student ?? ''}
          onClose={() => setSubmitOpen(false)}
          onSubmitted={(student) => setStoredCase({ ...storedCase, submission: { student } })}
        />
      )}

      {/* Importing is all or nothing (S56): the case arrives decoded, `load` replaces the
          lab atomically and the effect above stores it. The case of the file has its own
          key, so the brief of the document survives the reload (D32). */}
      <ImportDialog
        open={importOpen}
        lab={state.lab}
        onClose={() => setImportOpen(false)}
        onImport={(data) => {
          dispatch({ type: 'load', lab: data.lab });
          openCase(data);
          // The case of the file is what the student works on now, not the level (S70, D132).
          leaveLevel();
          resetCanvasZoom();
        }}
      />

      {/* The selector of S68: opening it never touches the lab; entering a level replaces it
          through the same door as an imported case, after asking when there is work to lose. */}
      <LevelsDialog
        open={levelsOpen}
        lab={state.lab}
        progress={progress}
        onClose={() => setLevelsOpen(false)}
        onEnter={enterLevel}
      />

      {/* The dictionary of D57: every analogy of the app, folded, in the language on screen. */}
      <DictionaryDialog open={dictionaryOpen} onClose={() => setDictionaryOpen(false)} />

      {/* D143: the five houses of «Proyectos» as the starting point of a free project. */}
      <DesignProjectDialog
        open={designOpen}
        lab={state.lab}
        onClose={() => setDesignOpen(false)}
        onDesign={designProject}
      />

      {/* The welcome of D55: the first visit, or «Cómo funciona» from the menu. It offers the
          first level of the walk, the selector, or the free editor, and every door remembers
          that it was read. */}
      <WelcomeDialog
        open={welcomeOpen}
        firstLevel={firstLevelIn(lang)}
        onStartLevel={startFirstLevel}
        onSeeLevels={() => {
          closeWelcome();
          setLevelsOpen(true);
        }}
        onClose={closeWelcome}
      />

      <div className="app__body">
        <DevicePalette state={state} dispatch={dispatch} busy={busy} draggingId={draggingId} />
        <LabCanvas
          state={state}
          statuses={statuses}
          dispatch={dispatch}
          travel={travel}
          busy={busy}
          onTravelEnd={endTravel}
          onDeviceDragChange={setDraggingId}
          lockedIds={lockedIds}
          floorPlan={floorPlan}
          resetZoomKey={zoomResetKey}
        />
        <div className="app__panel" inert={busy}>
          <DevicePanel
            state={state}
            statuses={statuses}
            dispatch={dispatch}
            busy={busy}
            onSend={startTravel}
            quiz={quiz}
            inLevel={inLevel}
            onQuizChange={refreshQuiz}
            lockedIds={lockedIds}
            levelId={activeLevel?.id ?? null}
          />
        </div>
      </div>

      {/* D148: the print-only sheet of the statement on screen; hidden except under `@media print`. */}
      {printRequest > 0 && !exportOpen && canPrintStatement ? (
        <PrintSheet
          level={activeLevel}
          meta={activeLevel === null ? storedCase.meta : null}
          mission={activeLevel === null ? storedCase.mission : null}
          lab={state.lab}
          levelId={activeLevel?.id ?? null}
        />
      ) : null}
    </div>
  );
}
