/**
 * The two languages of the app (S36, S37) and the keys of the interface catalogue (D22).
 *
 * Every string a student can read lives in `es.ts` and `en.ts` under one of these keys, so a
 * literal left in a component is a bug and a key missing from a dictionary fails to compile.
 */

import type { MissionGoalKind } from '../domain/mission';
import type {
  CaseMessageCode,
  DiagnosticMessageCode,
  DomainMessageCode,
  PlacedDeviceKind,
  PlacedVia,
} from '../domain/types';

export type Lang = 'es' | 'en';

/** Every message the domain can produce, re-exported so one type covers the whole catalogue. */
export type { CaseMessageCode, DomainMessageCode, MessageParams } from '../domain/types';

/**
 * Interface strings, grouped by the zone of the screen that owns them. The names are
 * `namespace.thing`, so a key tells where it is rendered without hunting for it.
 */
export type UiKey =
  // Shell: title, header buttons, banner and the two confirmation questions (D23).
  | 'app.title'
  | 'header.labGroup'
  | 'header.loadExample'
  | 'case.label'
  | 'case.untitled'
  | 'case.by'
  // The panel of a teacher's mission (S140, D132, D134): its name, and the notice of a mission well
  // done, with and without the stars of its goals of «buen diseño».
  | 'mission.panelTitle'
  | 'mission.done'
  | 'mission.doneStars'
  // The teacher's side (S137–S139, D133, D134): the four sections of the export dialog, the two
  // controls of the builder, its two actions and the notes that explain a limit.
  | 'mission.goalsTitle'
  | 'mission.goalsHint'
  | 'mission.designTitle'
  | 'mission.designHint'
  | 'mission.lockedTitle'
  | 'mission.lockedHint'
  | 'mission.materialTitle'
  | 'mission.materialHint'
  | 'mission.materialSwitch'
  | 'mission.materialRepeater'
  | 'mission.fieldKind'
  | 'mission.fieldDevice'
  | 'mission.fieldBand'
  | 'mission.fieldName'
  // D145: the four controls of a placement goal — device kind, room, condition and quantity.
  | 'mission.fieldDeviceKind'
  | 'mission.fieldRoom'
  | 'mission.fieldVia'
  | 'mission.fieldCount'
  | 'mission.add'
  | 'mission.remove'
  | 'mission.cap'
  | 'mission.needGoal'
  | 'mission.noEligible'
  | 'mission.duplicate'
  // D133: a goal whose device the lab no longer has is dropped when the dialog is refilled, in the
  // singular and in the plural, like the notice of the removed cables (D127).
  | 'mission.droppedOne'
  | 'mission.droppedMany'
  // S142 y D137: el aviso de un objetivo que solo se cumple moviendo un equipo, y el de uno que no
  // se puede cumplir. Los dos nombran la habitación que no tiene toma de pared (D120).
  | 'mission.needsMove'
  | 'mission.impossible'
  | 'mission.impossibleVia'
  // The five kinds of S138 and the placement goal of D145, named after the goal kind.
  | `mission.kind.${MissionGoalKind}`
  // D145: the labels of the condition select of a placement goal.
  | `mission.via.${PlacedVia}`
  // D145: the sentence of a placement goal, built from the device, the room and the condition.
  | 'levels.goalPlaced'
  | `placed.device.${PlacedDeviceKind}.one`
  | `placed.device.${PlacedDeviceKind}.many`
  | 'placed.via.online.one'
  | 'placed.via.online.many'
  | 'placed.via.wired.one.m'
  | 'placed.via.wired.one.f'
  | 'placed.via.wired.many.m'
  | 'placed.via.wired.many.f'
  | 'placed.via.wifi.one.m'
  | 'placed.via.wifi.one.f'
  | 'placed.via.wifi.many.m'
  | 'placed.via.wifi.many.f'
  | 'placed.via.5ghz.one.m'
  | 'placed.via.5ghz.one.f'
  | 'placed.via.5ghz.many.m'
  | 'placed.via.5ghz.many.f'
  | `placed.room.${'entrada' | 'salon' | 'cocina' | 'dormitorio' | 'estudio' | 'oficina' | 'bano' | 'jardin' | 'pasillo' | 'galeria' | 'invitados'}`
  | 'placed.room.unknown'
  // D143: «Diseñar proyecto», its dialog and the line that explains it.
  | 'header.designProject'
  | 'project.dialogTitle'
  | 'project.dialogHint'
  | 'header.clearLab'
  | 'header.shareCase'
  | 'header.submitSolution'
  | 'header.editAsMission'
  | 'header.importCase'
  // The bar of the artboard 05 (D56): the rest of the actions live behind one menu, which is
  // opened by its own name and lists «Cómo funciona» among its options (D55).
  | 'header.moreOptions'
  | 'header.menuHowItWorks'
  // S152, S153, D148 and D149: the print-only statement sheet of a level, case or mission.
  | 'print.action'
  | 'print.hint'
  | 'print.sheetLabel'
  | 'print.roomsTitle'
  | 'banner.dismiss'
  // D127 and S135: the one notice of the load of a house saved before the sockets, in the singular
  // and in the plural, like the material of a house (D94). The plural is the one that carries the
  // count.
  | 'banner.cablesRemovedOne'
  | 'banner.cablesRemovedMany'
  | 'confirm.loadExample'
  | 'confirm.clearLab'
  // Export dialog (S50–S52).
  | 'export.title'
  // S145 and D142: the dialog a student hands a received mission in with.
  | 'submit.title'
  | 'submit.hint'
  | 'submit.fieldStudent'
  | 'submit.needName'
  | 'submit.panelBy'
  | 'export.hint'
  | 'export.fieldTitle'
  | 'export.fieldBrief'
  | 'export.fieldAuthor'
  | 'export.linkLabel'
  | 'export.actionCopy'
  | 'export.actionDownload'
  | 'export.copied'
  | 'export.copyManual'
  | 'export.downloaded'
  // D147: «Entregar la casa vacía» and the derived placement requirements of the export dialog.
  | 'emptyHouse.sectionLabel'
  | 'emptyHouse.checkbox'
  | 'emptyHouse.hint'
  | 'emptyHouse.stay'
  | 'emptyHouse.place'
  | 'emptyHouse.offlineWarning'
  | 'emptyHouse.outsideWarning'
  | 'emptyHouse.overCapOne'
  | 'emptyHouse.overCapMany'
  // Import dialog (S53–S55).
  | 'import.title'
  | 'import.hint'
  | 'import.fieldLabel'
  | 'import.action'
  | 'import.chooseFile'
  | 'import.confirmReplace'
  | 'import.done'
  | 'import.empty'
  // The one word for closing, shared by both dialogs (S63).
  | 'dialog.close'
  // Language switcher (S36, D24).
  | 'lang.switcher'
  | 'lang.es'
  | 'lang.en'
  // Palette (D45): the title, the line under each label and the disabled router.
  | 'palette.label'
  | 'palette.title'
  | 'palette.taken'
  | 'palette.full'
  | 'palette.hint'
  | 'palette.trashHint'
  | 'palette.aboutSwitch'
  | 'palette.aboutLaptop'
  | 'palette.aboutDesktop'
  | 'palette.aboutPhone'
  | 'palette.aboutRepeater'
  | 'palette.aboutTv'
  | 'palette.aboutConsole'
  | 'palette.aboutPrinter'
  // Device names of the palette, resolved instead of `CAPABILITIES[kind].label` (S40).
  | 'kind.router'
  | 'kind.switch'
  | 'kind.laptop'
  | 'kind.desktop'
  | 'kind.phone'
  | 'kind.repeater'
  // D86: the three devices of the house, named as the specification fixes them (S107).
  | 'kind.tv'
  | 'kind.console'
  | 'kind.printer'
  | 'kind.internet'
  // D67: the word a default name starts with, when it differs from the label of the kind. The
  // repeater is called «Repetidor WiFi» and its devices are born «Repetidor-N».
  | 'name.repeater'
  // D93: the word a project compounds onto a printer name, so the goal of house 20 reads its own
  // language («Impresora-Oficina» / "Printer-Office") without the domain reading the catalogue.
  | 'name.office'
  // Canvas.
  | 'canvas.zone'
  | 'canvas.description'
  | 'canvas.emptyTitle'
  | 'canvas.emptyHint'
  | 'canvas.sending'
  | 'canvas.unknownDevice'
  | 'canvas.cableBetween'
  | 'canvas.portLabel'
  | 'canvas.deleteCable'
  | 'canvas.wifiOnline'
  | 'canvas.wifiOff'
  | 'canvas.wifiDisconnected'
  // S133: the name of a wall socket, written on its plate.
  | 'canvas.wallSocket'
  // State and sockets written in words on the canvas (D59, D60): the tag under each device,
  // the state inside its accessible name, and the floating label of a port.
  | 'canvas.tagOnline'
  | 'canvas.tagOffline'
  | 'canvas.statusWordOnline'
  | 'canvas.statusWordOffline'
  | 'canvas.deviceStatus'
  | 'canvas.portFree'
  | 'canvas.portOccupied'
  // D84: the accessible name of the padlock of a fixed device («Fijo» / "Fixed").
  | 'canvas.fixed'
  // D120: the words a sentence about a cable between rooms falls back to. `cable-no-socket`
  // carries the id of a room, and the interface puts its name from the plan of the level in its
  // place; when there is no plan on screen, or the device is outside every room, the sentence
  // says one of these two instead.
  | 'cables.outsideRooms'
  | 'cables.unknownRoom'
  // Zoom and panning of the canvas (D96–D98): the group in the corner, its four actions and
  // the percentage it announces. The hand is the only way a drag moves the plan (D98).
  | 'canvas.zoomGroup'
  | 'canvas.zoomOut'
  | 'canvas.zoomIn'
  | 'canvas.zoomFit'
  | 'canvas.zoomFitLabel'
  | 'canvas.zoomPercent'
  | 'canvas.pan'
  // The rooms of the floor plan of a project level (D85): the plan carries the keys and the
  // catalogue writes the words, so no room name is a literal of `src/ui/floorPlans.ts`.
  | 'room.entrada'
  | 'room.salon'
  | 'room.cocina'
  | 'room.dormitorio'
  | 'room.estudio'
  | 'room.oficina'
  | 'room.bano'
  | 'room.jardin'
  // D109: the corridor of the long house of the grandparents and its utility room.
  | 'room.pasillo'
  | 'room.galeria'
  // T4 of S125: the empty room of the bottom row of the same house, which used to share the word
  // «Dormitorio» with the bedroom of the lesson and sent students to the wrong room.
  | 'room.invitados'
  // The two bands of the WiFi, named once and read by the labels of the circles (D69) and by
  // the rows that say on which band a client or a repeater reached the network (D65, D67).
  | 'band.24'
  | 'band.5'
  // Shared state words: the panel rows and the hover summary say the same thing (S22, S29).
  | 'status.online'
  | 'status.offline'
  // Selected device panel (D47): the blocks in the order of the artboard, the two disclosures
  // of the technical detail and the glossary that every term with an analogy carries (D46).
  | 'panel.label'
  | 'panel.internetFixed'
  // D84: the line that explains why a device of a project level cannot move nor be removed.
  | 'panel.fixedNote'
  | 'panel.connections'
  | 'panel.address'
  | 'panel.configuration'
  | 'panel.details'
  | 'panel.ports'
  | 'panel.phoneNoCable'
  | 'panel.connectByCable'
  // Cabling with clicks (D52): the two media of «¿Cómo se conecta?», the question of the
  // target list, the sockets each device still has free, and the row of a cable already made.
  | 'panel.byCable'
  | 'panel.byWifi'
  | 'panel.plugInto'
  | 'panel.freeSocketOne'
  | 'panel.freeSockets'
  | 'panel.plugHint'
  | 'panel.pluggedInto'
  | 'panel.cableTarget'
  | 'panel.cables'
  | 'panel.send'
  | 'panel.noTargets'
  | 'panel.allConcepts'
  // D65 and D67: the band and the emitter of a link, the join of a repeater and the repeater
  // that stands outside the circles of the router.
  | 'panel.wifiBand'
  | 'panel.repeaterUplink'
  | 'panel.repeaterOutside'
  // D106: las paredes que atraviesa la señal, en singular y en plural, tras una coma.
  | 'panel.wallsOne'
  | 'panel.wallsMany'
  // The «?» of the glossary (D46): the question it asks, and the short name of each term.
  | 'glossary.question'
  | 'glossary.ip'
  | 'glossary.mac'
  | 'glossary.dhcp'
  | 'glossary.gateway'
  | 'glossary.wifi'
  | 'glossary.cable'
  // D73 and D69: the two bands carry their own «?», with their advantages and disadvantages.
  | 'glossary.band24'
  | 'glossary.band5'
  // Field labels.
  | 'field.name'
  | 'field.mac'
  | 'field.ip'
  | 'field.gateway'
  | 'field.internet'
  | 'field.ethernet'
  | 'field.wifi'
  | 'field.ipAddress'
  | 'field.manualIp'
  | 'field.routerLanIp'
  | 'field.wanAddress'
  | 'field.noConnection'
  | 'field.dhcpStart'
  | 'field.dhcpEnd'
  | 'field.destination'
  // Port state and port names.
  | 'port.lan'
  | 'port.numbered'
  | 'port.wan'
  | 'port.ethernet'
  | 'port.occupied'
  | 'port.free'
  // Addressing mode of a client.
  | 'mode.dhcp'
  | 'mode.manual'
  // Buttons that act on the lab.
  | 'action.connectWifi'
  | 'action.disconnectWifi'
  | 'action.unplug'
  | 'action.disconnect'
  | 'action.send'
  | 'action.deleteDevice'
  // Undo and redo of the lab, in the header and on the keyboard (S85).
  | 'action.undo'
  | 'action.redo'
  // The failed send, when the route does not exist at all (S23).
  | 'send.noRoute'
  | 'send.unknownDestination'
  // Levels: the «Desafíos» entry, its selector, the goal panel and the banner (S71).
  | 'levels.action'
  | 'levels.selectorTitle'
  | 'levels.selectorHint'
  | 'levels.resume'
  | 'levels.completedBadge'
  // The three difficulties a level can declare: the badge always writes the word (S75), and the
  // filter of S102 reuses the same three words for three of its four buttons.
  | 'levels.difficultyEasy'
  | 'levels.difficultyMedium'
  | 'levels.difficultyHard'
  // S102, D81 and D88: the name of the group that filters the grid, the neutral «Todos» and the
  // fifth button of «Proyectos», which shows the houses of S109 and D109.
  | 'levels.filterLabel'
  | 'levels.filterAll'
  | 'levels.filterProjects'
  // D88: the tag a project card wears next to the difficulty badge.
  | 'levels.projectTag'
  | 'levels.goalOnline'
  | 'levels.goalManualOnline'
  | 'levels.goalAddressIs'
  | 'levels.goalRouterNetwork'
  | 'levels.goalDeviceNamed'
  // D71: the goal that holds devices where the level put them, and the conjunction that joins
  // their names in the language on screen.
  | 'levels.goalStaysPut'
  | 'levels.namesJoin'
  // D77: the goal that asks for a WiFi band, with the band word the catalogue already has.
  | 'levels.goalBandIs'
  // D82: the goal that asks which emitter serves a device on the WiFi.
  | 'levels.goalWifiVia'
  // D90: the design goal that asks a device to browse over a cable and not over the WiFi.
  | 'levels.goalWiredOnline'
  // S111, S112 and D94: the «Buen diseño» section of a project, the material it allows and the
  // three stars, with the sentence of what is left for the next one.
  | 'levels.designTitle'
  | 'levels.designOptional'
  | 'levels.materialLine'
  | 'levels.materialNone'
  // D94 and R3-001: the sentence of a house that allows none of one kind but some of the other,
  // «Sin switches y como mucho 1 repetidor» / "No switches and at most 1 repeater".
  | 'levels.materialWithoutSwitches'
  | 'levels.materialWithoutRepeaters'
  | 'levels.materialSwitchOne'
  | 'levels.materialSwitches'
  | 'levels.materialRepeaterOne'
  | 'levels.materialRepeaters'
  | 'levels.starsLabel'
  | 'levels.doneStars'
  | 'levels.nextStarDesign'
  | 'levels.nextStarMaterial'
  | 'levels.goalMet'
  // The first pending goal is where the student stands, and the band says so in words (D58).
  | 'levels.goalNow'
  | 'levels.goalPending'
  | 'levels.panelTitle'
  // D95: the one-row header of the panel — how many mandatory goals are done — and the two
  // buttons that fold the brief and the whole panel to that row.
  | 'levels.progress'
  | 'levels.showBrief'
  | 'levels.hideBrief'
  | 'levels.collapse'
  | 'levels.expand'
  // «Qué vas a practicar: …», the line of each level that the band and the card carry (D58).
  | 'levels.learnLine'
  | 'levels.done'
  | 'levels.next'
  | 'levels.backToLevels'
  | 'levels.finishedAll'
  // The ten levels, one title for the selector card and one brief for the panel each.
  | 'levels.enchufa-portatil.title'
  | 'levels.enchufa-portatil.brief'
  | 'levels.falta-cable-internet.title'
  | 'levels.falta-cable-internet.brief'
  | 'levels.wifi-sin-enganchar.title'
  | 'levels.wifi-sin-enganchar.brief'
  | 'levels.switch-del-aula.title'
  | 'levels.switch-del-aula.brief'
  | 'levels.ip-puesta-a-mano.title'
  | 'levels.ip-puesta-a-mano.brief'
  | 'levels.lio-de-cables.title'
  | 'levels.lio-de-cables.brief'
  | 'levels.monta-el-aula.title'
  | 'levels.monta-el-aula.brief'
  | 'levels.reparto-de-direcciones.title'
  | 'levels.reparto-de-direcciones.brief'
  // The two levels of S74, added after the eight of S72 and leaving them untouched.
  | 'levels.la-red-del-otro-aula.title'
  | 'levels.la-red-del-otro-aula.brief'
  | 'levels.el-aula-rotulada.title'
  | 'levels.el-aula-rotulada.brief'
  // The eleventh level of D71, the challenge of the repeater, added after the ten of S72/S74.
  | 'levels.el-movil-del-fondo.title'
  | 'levels.el-movil-del-fondo.brief'
  // The six levels of D75, the ones of S103, added after the eleven without touching them.
  | 'levels.la-wifi-apagada.title'
  | 'levels.la-wifi-apagada.brief'
  | 'levels.mas-rapido-en-5ghz.title'
  | 'levels.mas-rapido-en-5ghz.brief'
  | 'levels.dos-con-la-misma-ip.title'
  | 'levels.dos-con-la-misma-ip.brief'
  | 'levels.el-repetidor-mal-puesto.title'
  | 'levels.el-repetidor-mal-puesto.brief'
  | 'levels.se-acabaron-las-direcciones.title'
  | 'levels.se-acabaron-las-direcciones.brief'
  | 'levels.la-casa-con-tres-averias.title'
  | 'levels.la-casa-con-tres-averias.brief'
  // D87 and S109: the three houses of «Proyectos», appended after the seventeen, and D109: the
  // fourth one, the house of the grandparents, and the fifth, the big shared flat.
  | 'levels.el-piso-de-estudiantes.title'
  | 'levels.el-piso-de-estudiantes.brief'
  | 'levels.la-casa-familiar.title'
  | 'levels.la-casa-familiar.brief'
  | 'levels.la-casa-con-oficina.title'
  | 'levels.la-casa-con-oficina.brief'
  | 'levels.la-casa-de-los-abuelos.title'
  | 'levels.la-casa-de-los-abuelos.brief'
  // D109 and D112: the big shared flat, the fifth house of «Proyectos».
  | 'levels.el-piso-compartido.title'
  | 'levels.el-piso-compartido.brief'
  // One line of «what you will practise» per level, in both languages (D58).
  | 'levels.enchufa-portatil.learn'
  | 'levels.falta-cable-internet.learn'
  | 'levels.wifi-sin-enganchar.learn'
  | 'levels.switch-del-aula.learn'
  | 'levels.ip-puesta-a-mano.learn'
  | 'levels.lio-de-cables.learn'
  | 'levels.monta-el-aula.learn'
  | 'levels.reparto-de-direcciones.learn'
  | 'levels.la-red-del-otro-aula.learn'
  | 'levels.el-aula-rotulada.learn'
  | 'levels.el-movil-del-fondo.learn'
  | 'levels.la-wifi-apagada.learn'
  | 'levels.mas-rapido-en-5ghz.learn'
  | 'levels.dos-con-la-misma-ip.learn'
  | 'levels.el-repetidor-mal-puesto.learn'
  | 'levels.se-acabaron-las-direcciones.learn'
  | 'levels.la-casa-con-tres-averias.learn'
  // D87, S109 and D109: what each house of «Proyectos» is practised with.
  | 'levels.el-piso-de-estudiantes.learn'
  | 'levels.la-casa-familiar.learn'
  | 'levels.la-casa-con-oficina.learn'
  | 'levels.la-casa-de-los-abuelos.learn'
  // D109 and D112: what the big shared flat is practised with.
  | 'levels.el-piso-compartido.learn'
  // The dictionary of the menu (D57): the title of the dialog and of its option.
  | 'dictionary.title'
  // The two lists an analogy may carry (D73), in the dictionary and in the «?» of the panel.
  | 'analogy.pros'
  | 'analogy.cons'
  // The welcome of the first visit (D55), its three steps, its strip and its three doors.
  | 'welcome.title'
  | 'welcome.lead'
  | 'welcome.step1'
  | 'welcome.step1Text'
  | 'welcome.step2'
  | 'welcome.step2Text'
  | 'welcome.step3'
  | 'welcome.step3Text'
  | 'welcome.firstChallenge'
  | 'welcome.note'
  | 'welcome.startLevel1'
  | 'welcome.seeAllLevels'
  | 'welcome.freeLab'
  // The socratic diagnosis (S76–S80): the question of the panel, the hint button, the feedback
  // of the risk, the reveal line and the blocked send, then one short label and one hint for
  // each of the eleven rows of the diagnostic table, named after the code they belong to.
  | 'quiz.question'
  | 'quiz.hintAction'
  | 'quiz.hit'
  | 'quiz.miss'
  | 'quiz.reveal'
  | 'quiz.blockedSend'
  | `quiz.option.${DiagnosticMessageCode}`
  | `quiz.hint.${DiagnosticMessageCode}`;

/** Any key of the catalogue: an interface string, a domain message or a case failure (S57). */
export type MessageKey = UiKey | DomainMessageCode | CaseMessageCode;

/**
 * The one message of the load that is not a refusal (D127, S135): a house saved before the sockets
 * lost the cables the rule of D120 does not allow. It is not an answer to an action of the student,
 * so it is not a domain code; and it is not a sentence of the interface either, because it reaches
 * the banner through the same `messageCode` of the reducer as every failure. Its two keys are the
 * singular and the plural — like the material of a house (D94), the count picks one when the stored
 * lab is upgraded — so the catalogue writes the banner in the language on screen (S38).
 */
export type NoticeMessageCode = 'banner.cablesRemovedOne' | 'banner.cablesRemovedMany';
