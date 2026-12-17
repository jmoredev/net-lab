import type { CaseMessageCode, DomainMessageCode } from '../domain/types';
import type { UiKey } from './types';

/**
 * English dictionary (D22, S38). It mirrors the Spanish one key by key — TypeScript refuses
 * a dictionary with a key missing — and it is written as English, not as a word-by-word
 * copy of the Spanish sentence: the student reads the same idea, not the same syntax (S42).
 */
export const EN: Record<UiKey | DomainMessageCode | CaseMessageCode, string> = {
  // Shell
  'app.title': 'Net-Lab — network lab',
  'header.labGroup': 'Lab',
  'header.loadExample': 'Load example',
  'case.label': 'Case brief',
  'case.untitled': 'Untitled case',
  'case.by': 'By {author}',
  // S140 and D132: the panel of a teacher's mission and its notice, with and without stars.
  'mission.panelTitle': 'Mission goals',
  'mission.done': 'Mission complete!',
  'mission.doneStars': 'Mission complete! You have earned {stars}.',
  // S137–S139 and D133: the builder of goals of the export dialog, with its extras.
  'mission.goalsTitle': 'Goals',
  'mission.goalsHint':
    'Choose the kind and the device, then add the goal to the list. The student sees these goals as steps.',
  'mission.designTitle': 'Good design (optional)',
  'mission.designHint': 'Goals that rate one to three stars.',
  'mission.lockedTitle': 'Fixed devices',
  'mission.lockedHint': 'Fixed devices cannot be moved or deleted.',
  'mission.materialTitle': 'Material (optional)',
  'mission.materialHint': 'Leave both empty for no limit.',
  'mission.materialSwitch': 'Switches',
  'mission.materialRepeater': 'Repeaters',
  'mission.fieldKind': 'Kind',
  'mission.fieldDevice': 'Device',
  'mission.fieldBand': 'Band',
  'mission.fieldName': 'Name it must have',
  // D145: the four controls of a placement goal.
  'mission.fieldDeviceKind': 'Device type',
  'mission.fieldRoom': 'Room',
  'mission.fieldVia': 'Condition',
  'mission.fieldCount': 'Quantity',
  'mission.add': 'Add',
  'mission.remove': 'Remove',
  'mission.cap': 'At most {max}.',
  'mission.needGoal':
    'The extras are only exported when there is at least one goal: add one and they will turn on.',
  'mission.noEligible': 'No device can meet this goal.',
  'mission.duplicate': 'That goal is already in the list.',
  'mission.droppedOne': '1 goal was dropped because its device is no longer in the lab.',
  'mission.droppedMany':
    '{count} goals were dropped because their devices are no longer in the lab.',
  // S142 and D137: the warning of a goal the wall sockets do not let be met. `room` arrives already
  // written with the name of the room without a socket (`roomName`, D120).
  'mission.needsMove':
    'Only possible if the student moves a device: {room} has no wall socket.',
  'mission.impossible': 'Cannot be met: {room} has no wall socket.',
  // R3-001: the condition the device kind does not support (a phone by cable, a PC over WiFi).
  'mission.impossibleVia': 'Cannot be met: that device type does not support that condition.',
  // S138 and D145: the five goal kinds and the placement goal, with the name the card shows.
  'mission.kind.placed': 'Device in a room',
  'mission.kind.online': 'Reaches the Internet',
  'mission.kind.wired-online': 'Browses over a cable',
  'mission.kind.band-is': 'Browses over WiFi on a band',
  'mission.kind.manual-online': 'Browses with a manual IP',
  'mission.kind.device-named': 'Has a given name',
  // D145: the four conditions of a placement goal.
  'mission.via.online': 'reaches the Internet',
  'mission.via.wired': 'by cable',
  'mission.via.wifi': 'over WiFi',
  'mission.via.5ghz': 'over WiFi on 5 GHz',
  // D143: the teacher's workshop over one of the five houses.
  'header.designProject': 'Design a project',
  'project.dialogTitle': 'Design a project',
  'project.dialogHint':
    'Pick a house to start a free project: you will have its walls, rooms and wall sockets, with no devices except the router.',
  'header.clearLab': 'Clear lab',
  'header.shareCase': 'Share case',
  'header.submitSolution': 'Hand in solution',
  'header.editAsMission': 'Edit as a new mission',
  'header.importCase': 'Open case',
  // The bar of artboard 05 (D56): every other action lives behind this menu.
  'header.moreOptions': 'More options',
  'header.menuHowItWorks': 'How it works',
  // S152, S153, D148 and D149: the statement sheet printed through the browser dialog.
  'print.action': 'Statement as PDF',
  'print.hint': 'In the print dialog, choose "Save as PDF".',
  'print.sheetLabel': 'Printable statement',
  'print.roomsTitle': 'Rooms',
  'banner.dismiss': 'Dismiss',
  // D127 and S135: the notice of a house saved before the sockets, when the cable that cannot pass
  // between rooms has been removed. Singular and plural, with the count in the second one.
  'banner.cablesRemovedOne': '1 cable was removed because it cannot pass between rooms without a wall socket.',
  'banner.cablesRemovedMany': '{count} cables were removed because they cannot pass between rooms without a wall socket.',
  'confirm.loadExample': 'Load the example? Every device and cable in the lab will be removed.',
  'confirm.clearLab': 'Clear the lab? Every device and cable will be removed.',

  // Export dialog (S50–S52)
  'export.title': 'Share the case',
  'submit.title': 'Hand in solution',
  'submit.hint':
    'Share your solution with your teacher. The mission travels as it is: it cannot be changed here.',
  'submit.fieldStudent': 'Your name',
  'submit.needName': 'Write your name to hand in the solution.',
  'submit.panelBy': 'Handed in by {student}',
  'export.hint':
    'Copy the link or download the file. The three fields are optional: leave them empty to share only the lab.',
  'export.fieldTitle': 'Title',
  'export.fieldBrief': 'Brief',
  'export.fieldAuthor': 'Author',
  'export.linkLabel': 'Case link',
  'export.actionCopy': 'Copy link',
  'export.actionDownload': 'Download .json',
  'export.copied': 'Link copied.',
  'export.copyManual': 'It could not be copied on its own. The link is selected: press Ctrl+C.',
  'export.downloaded': 'Download started: {file}',
  // D147: «Hand over the empty house», the device-by-device choice and the derived notices.
  'emptyHouse.sectionLabel': 'Empty house',
  'emptyHouse.checkbox': 'Hand over the empty house',
  'emptyHouse.hint':
    'Choose which devices stay in the plan and which the student must place. Clients the student places become placement goals.',
  'emptyHouse.stay': 'Stays',
  'emptyHouse.place': 'Student places it',
  'emptyHouse.offlineWarning': 'In your setup, {name} does not reach the Internet.',
  'emptyHouse.outsideWarning':
    'In your setup, {name} is outside every room: no requirement was created.',
  'emptyHouse.overCapOne':
    '1 derived requirement was left out: the mission already has the maximum of {max} goals.',
  'emptyHouse.overCapMany':
    '{count} derived requirements were left out: the mission already has the maximum of {max} goals.',

  // Import dialog (S53–S55)
  'import.title': 'Open a case',
  'import.hint':
    'Paste the link, the code or the contents of the .json file. You can also drop it here.',
  'import.fieldLabel': 'Link, code or file',
  'import.action': 'Open',
  'import.chooseFile': 'Choose a file',
  'import.confirmReplace': 'This replaces the lab you have open. Continue?',
  'import.done': 'Case opened: {title}',
  'import.empty': 'Paste something first.',

  // Shared by both dialogs (S63)
  'dialog.close': 'Close',

  // Language switcher (S36)
  'lang.switcher': 'Language',
  'lang.es': 'ES',
  'lang.en': 'ENG',

  // Palette (D45)
  'palette.label': 'Device palette',
  'palette.title': 'Add',
  'palette.taken': 'There is one already',
  'palette.full': 'The lab already holds {max} devices.',
  'palette.hint': 'Click a device to add it, or drag it onto the canvas.',
  'palette.trashHint': 'Drop here to delete',
  'palette.aboutSwitch': 'More cable sockets',
  'palette.aboutLaptop': 'Cable or WiFi',
  'palette.aboutDesktop': 'Cable only',
  'palette.aboutPhone': 'WiFi only',
  'palette.aboutRepeater': 'Extends the router WiFi where it does not reach.',
  // D86: the help line of the three devices of the house (S107).
  'palette.aboutTv': 'Cable or WiFi.',
  'palette.aboutConsole': 'Cable or WiFi; better by cable.',
  'palette.aboutPrinter': 'WiFi or cable; the whole house shares it.',

  // Device kinds: the names of the palette and the names a device is born with (D44, D45).
  'kind.router': 'Router',
  'kind.switch': 'Switch',
  'kind.laptop': 'Laptop',
  'kind.desktop': 'PC',
  'kind.phone': 'Smartphone',
  'kind.repeater': 'WiFi repeater',
  // D86: the three devices of the house; the label of the kind names its devices too.
  'kind.tv': 'Smart TV',
  'kind.console': 'Console',
  'kind.printer': 'Printer',
  'kind.internet': 'Internet',
  // D67: the label of the kind and the word its devices are born with are not the same.
  'name.repeater': 'Repeater',
  // D93: the word a project compounds the office printer's name with: "Printer-Office".
  'name.office': 'Office',

  // Canvas
  'canvas.zone': 'Canvas',
  'canvas.description':
    'Network lab canvas: drag a device to move it and click one to open its panel',
  'canvas.emptyTitle': 'Only the Internet is here: build your network.',
  'canvas.emptyHint': 'Click «Router» in «Add» to start; then add a laptop and connect it.',
  'canvas.sending': 'Sending a packet from {from} to {to}',
  'canvas.unknownDevice': 'a device',
  'canvas.cableBetween': 'Cable between {from} and {to}',
  'canvas.portLabel': '{device}, {port}',
  'canvas.deleteCable': 'Delete the selected cable',
  'canvas.wifiOnline': 'WiFi connected',
  'canvas.wifiOff': 'WiFi switched off',
  'canvas.wifiDisconnected': 'WiFi not joined',
  // S133: the name of a wall socket, written on its plate.
  'canvas.wallSocket': 'Wall socket',
  // D60: the tag under each device carries the symbol and the word, never the colour alone.
  'canvas.tagOnline': '✓ Online',
  'canvas.tagOffline': '✕ No Internet',
  'canvas.statusWordOnline': 'online',
  'canvas.statusWordOffline': 'no Internet',
  'canvas.deviceStatus': '{device}, {status}',
  // D59: the floating label of a socket, free or taken.
  'canvas.portFree': '{port} · free',
  'canvas.portOccupied': 'Occupied by {device}',
  // D84: the accessible name of the padlock of a device the level fixed.
  'canvas.fixed': 'Fixed',
  // D120: the name a room is called when its plan is not on screen, and the space of everything
  // that stands outside every room (D119).
  'cables.outsideRooms': 'the outside',
  'cables.unknownRoom': 'that room',
  // Zoom and panning of the canvas (D97, D96): the group in the corner, its three actions and
  // the percentage it announces without interrupting.
  'canvas.zoomGroup': 'Canvas zoom',
  'canvas.zoomOut': 'Zoom out',
  'canvas.zoomIn': 'Zoom in',
  'canvas.zoomFit': 'Fit',
  'canvas.zoomFitLabel': 'Fit to space',
  'canvas.zoomPercent': '{percent}%',
  // D98: the accessible name of the hand button, which turns a drag into a scroll.
  'canvas.pan': 'Pan the plan',

  // The rooms of the floor plan of a project (D85): catalogue keys, never literals.
  'room.entrada': 'Hall',
  'room.salon': 'Living room',
  'room.cocina': 'Kitchen',
  'room.dormitorio': 'Bedroom',
  'room.estudio': 'Study',
  'room.oficina': 'Office',
  'room.bano': 'Bathroom',
  'room.jardin': 'Garden',
  // D109: the long corridor of the grandparents house and its utility room.
  'room.pasillo': 'Corridor',
  'room.galeria': 'Utility room',
  // T4 of S125: the empty room of the bottom row, no longer called like the bedroom of the
  // lesson, so no student aims at the wrong door.
  'room.invitados': 'Guest room',

  // The two WiFi bands (D69, D65): the label of the circle and the row of the panel agree.
  'band.24': '2.4 GHz',
  'band.5': '5 GHz',

  // Shared state words
  'status.online': 'Has Internet access',
  'status.offline': 'No Internet access',

  // Device panel (D47)
  'panel.label': 'Selected device panel',
  'panel.internetFixed': 'The Internet node is fixed: it cannot be moved or removed.',
  // D84: the same for the devices a «Proyectos» level fixes.
  'panel.fixedNote': 'This device is fixed on the floor plan: you can configure it, but you cannot move or remove it.',
  'panel.connections': 'How does it connect?',
  'panel.address': 'Its address on the network',
  'panel.configuration': 'Settings',
  'panel.details': 'Technical details',
  'panel.ports': 'Ports',
  'panel.phoneNoCable': 'A phone takes no cable: it connects over WiFi only.',
  'panel.connectByCable': 'Connect with a cable',
  // D52: cabling with clicks, in English too.
  'panel.byCable': 'With a cable',
  'panel.byWifi': 'Over WiFi',
  'panel.plugInto': 'Which device do you plug it into?',
  'panel.freeSocketOne': '1 free socket',
  'panel.freeSockets': '{count} free sockets',
  'panel.plugHint': 'The first free socket is used. You can change it in «Technical details».',
  'panel.pluggedInto': 'Plugged into {device} · {port}',
  'panel.cableTarget': '{device} · {sockets}',
  'panel.cables': 'Cables',
  'panel.send': 'Send a test packet',
  'panel.noTargets': 'There is no other device to send to.',
  'panel.allConcepts': 'All key ideas',
  // D65 and D67: the band and the emitter of a device link, and the repeater that has not joined.
  'panel.wifiBand': 'Connected on {band} to {device}',
  'panel.repeaterUplink': 'Joined to {device} on {band}',
  'panel.repeaterOutside': 'Outside the router coverage',
  // D106: la línea de la banda añade las paredes que atraviesa la señal.
  'panel.wallsOne': ', through 1 wall',
  'panel.wallsMany': ', through {count} walls',

  // The glossary of the panel (D46): the question of the «?» and the term it asks about.
  'glossary.question': 'What is {term}?',
  'glossary.ip': 'the IP',
  'glossary.mac': 'the MAC',
  'glossary.dhcp': 'DHCP',
  'glossary.gateway': 'the gateway',
  'glossary.wifi': 'the WiFi',
  'glossary.cable': 'a cable versus WiFi',
  // D73: both bands carry their own «?», with their advantages and disadvantages.
  'glossary.band24': 'the 2.4 GHz band',
  'glossary.band5': 'the 5 GHz band',

  // Fields
  'field.name': 'Name',
  'field.mac': 'MAC',
  'field.ip': 'IP',
  'field.gateway': 'Gateway',
  'field.internet': 'Internet',
  'field.ethernet': 'Cable enabled',
  'field.wifi': 'WiFi',
  'field.ipAddress': 'IP address',
  'field.manualIp': 'Manual IP',
  'field.routerLanIp': 'Router LAN address',
  'field.wanAddress': 'WAN address',
  'field.noConnection': 'Not connected',
  'field.dhcpStart': 'DHCP range: from',
  'field.dhcpEnd': 'DHCP range: to',
  'field.destination': 'Destination',

  // Ports
  'port.lan': 'LAN {number}',
  'port.numbered': 'Port {number}',
  'port.wan': 'WAN',
  'port.ethernet': 'Ethernet',
  'port.occupied': 'Used by {device}',
  'port.free': 'Free',

  // Addressing mode
  'mode.dhcp': 'Automatic (DHCP)',
  'mode.manual': 'Manual',

  // Actions
  'action.connectWifi': 'Connect over WiFi',
  'action.disconnectWifi': 'Leave the WiFi',
  'action.unplug': 'Unplug',
  'action.disconnect': 'Disconnect',
  'action.send': 'Send',
  'action.deleteDevice': 'Delete device',
  // Undo and redo of the header, the same action as their shortcuts (S83, S85).
  'action.undo': 'Undo',
  'action.redo': 'Redo',

  // No route at all (S23)
  'send.noRoute': 'There is no route to {name}.',
  'send.unknownDestination': 'the destination',

  // Levels (S71): the «Desafíos» entry, its selector, the goal panel and its banner, then the
  // ten levels of S72 and S74 with one title and one brief each. The goal lines are templates:
  // the panel fills `{name}` with the device the level asks about.
  'levels.action': 'Challenges',
  'levels.selectorTitle': 'Challenges',
  'levels.selectorHint': 'Pick a level: you can jump to any of them and come back another day.',
  'levels.resume': 'Continue here',
  'levels.completedBadge': 'Completed',
  // S75: the difficulty of each level, always as a word; colour only reinforces it.
  'levels.difficultyEasy': 'Easy',
  'levels.difficultyMedium': 'Medium',
  'levels.difficultyHard': 'Hard',
  // S102, D81 and D88: the filter of the selector. The three words are the ones of the badge;
  // «All» is the neutral button, the one pressed when the dialog opens, and «Projects» the one
  // that shows the three houses of S109.
  'levels.filterLabel': 'Filter by difficulty',
  'levels.filterAll': 'All',
  'levels.filterProjects': 'Projects',
  // D88: the tag of a project card, next to its difficulty.
  'levels.projectTag': 'Project',
  'levels.goalOnline': '{name} reaches the Internet',
  'levels.goalManualOnline': '{name} browses with its manual IP',
  // S73: the three goals of concrete configuration, with the parameters the panel fills in.
  'levels.goalAddressIs': '{name} browses with exactly the IP {ip} and the gateway {gateway}',
  'levels.goalRouterNetwork': 'The router network is {ip} and its DHCP range runs from {start} to {end}',
  'levels.goalDeviceNamed': '{name} is renamed to {target}',
  // D71: the goal that asks the devices not to be moved, with the list of their names, and the
  // conjunction the panel joins that list with («Router and Smartphone-1»).
  'levels.goalStaysPut': '{names} stay where the level put them',
  'levels.namesJoin': '{names} and {next}',
  // D77: the goal that asks for a WiFi band, with the word the catalogue already has.
  'levels.goalBandIs': '{name} browses on {band}',
  // D82: the goal that asks which emitter gives a device its WiFi.
  'levels.goalWifiVia': '{name} browses on the WiFi of {emitter}',
  // D90: the design goal that asks a device to browse over a cable and not over the WiFi.
  'levels.goalWiredOnline': '{name} browses over a cable',
  // D145: a placement requirement, with its device, room and condition already written.
  'levels.goalPlaced': '{device} {room} {condition}',
  'placed.device.laptop.one': 'A laptop',
  'placed.device.laptop.many': '{count} laptops',
  'placed.device.desktop.one': 'A desktop PC',
  'placed.device.desktop.many': '{count} desktop PCs',
  'placed.device.phone.one': 'A phone',
  'placed.device.phone.many': '{count} phones',
  'placed.device.tv.one': 'A smart TV',
  'placed.device.tv.many': '{count} smart TVs',
  'placed.device.console.one': 'A console',
  'placed.device.console.many': '{count} consoles',
  'placed.device.printer.one': 'A printer',
  'placed.device.printer.many': '{count} printers',
  'placed.via.online.one': 'that reaches the Internet',
  'placed.via.online.many': 'that reach the Internet',
  'placed.via.wired.one.m': 'connected by cable',
  'placed.via.wired.one.f': 'connected by cable',
  'placed.via.wired.many.m': 'connected by cable',
  'placed.via.wired.many.f': 'connected by cable',
  'placed.via.wifi.one.m': 'connected over WiFi',
  'placed.via.wifi.one.f': 'connected over WiFi',
  'placed.via.wifi.many.m': 'connected over WiFi',
  'placed.via.wifi.many.f': 'connected over WiFi',
  'placed.via.5ghz.one.m': 'connected over WiFi on 5 GHz',
  'placed.via.5ghz.one.f': 'connected over WiFi on 5 GHz',
  'placed.via.5ghz.many.m': 'connected over WiFi on 5 GHz',
  'placed.via.5ghz.many.f': 'connected over WiFi on 5 GHz',
  'placed.room.entrada': 'in the hall',
  'placed.room.salon': 'in the living room',
  'placed.room.cocina': 'in the kitchen',
  'placed.room.dormitorio': 'in the bedroom',
  'placed.room.estudio': 'in the study',
  'placed.room.oficina': 'in the office',
  'placed.room.bano': 'in the bathroom',
  'placed.room.jardin': 'in the garden',
  'placed.room.pasillo': 'in the corridor',
  'placed.room.galeria': 'in the utility room',
  'placed.room.invitados': 'in the guest room',
  'placed.room.unknown': 'in that room',
  // S111, S112 and D94: the «Good design» section of a project and its optional mark.
  'levels.designTitle': 'Good design',
  'levels.designOptional': 'Optional',
  // D94: the material a house allows on top of what it hands over, with both plurals and the
  // case of allowing none of a kind spelled out instead of a bare zero. A house that allows none
  // of one kind says so instead of leaving it out (R3-001): house 19 allows no switch.
  'levels.materialLine': 'At most {material}',
  'levels.materialNone': 'No switches or repeaters',
  'levels.materialWithoutSwitches': 'No switches and at most {material}',
  'levels.materialWithoutRepeaters': 'At most {material} and no repeaters',
  'levels.materialSwitchOne': '1 switch',
  'levels.materialSwitches': '{count} switches',
  'levels.materialRepeaterOne': '1 repeater',
  'levels.materialRepeaters': '{count} repeaters',
  // D94: the stars always carry text: the symbol alone is never the answer.
  'levels.starsLabel': '{stars} of 3 stars',
  // D94: the banner of a completed project says the stars and what is left for the next one.
  'levels.doneStars': 'Level complete! You have earned {stars}.',
  'levels.nextStarDesign': 'For the next star, meet the «Good design» goals.',
  'levels.nextStarMaterial': 'For the next star, do not leave extra switches or repeaters behind.',
  // The state of a goal, said out loud: colour alone never reaches a screen reader (S69).
  'levels.goalMet': 'Done',
  // D58: the first pending goal is where the student stands, and it says so in words.
  'levels.goalNow': 'You are here',
  'levels.goalPending': 'Pending',
  'levels.panelTitle': 'Level goals',
  // D95: the one-row header says how many mandatory goals are done, and the two buttons fold
  // the brief and the whole panel down to that row.
  'levels.progress': '{done}/{total} goals',
  'levels.showBrief': 'Show brief',
  'levels.hideBrief': 'Hide brief',
  'levels.collapse': 'Collapse',
  'levels.expand': 'Expand',
  // D58: the line of what each level is practised with, for the band and for the card.
  'levels.learnLine': 'What you will practise: {text}',
  'levels.done': 'Level complete!',
  'levels.next': 'Next level',
  'levels.backToLevels': 'Back to the levels',
  'levels.finishedAll': 'You have completed every level.',

  'levels.enchufa-portatil.title': 'Plug in the laptop',
  'levels.enchufa-portatil.brief':
    'The laptop has no cable at all. Connect it to the router so it can reach the Internet.',
  'levels.falta-cable-internet.title': 'The Internet cable is missing',
  'levels.falta-cable-internet.brief':
    'The local network is wired up just fine, but the router cannot reach the Internet. Check its connections.',
  'levels.wifi-sin-enganchar.title': 'WiFi not joined',
  'levels.wifi-sin-enganchar.brief':
    'The laptop has its WiFi switched on, but it has not joined the router network.',
  'levels.switch-del-aula.title': 'The classroom switch',
  'levels.switch-del-aula.brief':
    'Cable the three PCs to the switch and the switch to the router, so the whole class can browse.',
  'levels.ip-puesta-a-mano.title': 'The hand-set IP',
  'levels.ip-puesta-a-mano.brief':
    'The laptop has a manual IP from another network. Fix it so it can browse, without switching to DHCP.',
  'levels.lio-de-cables.title': 'A tangle of cables',
  'levels.lio-de-cables.brief':
    'Three devices and three different problems: no cable, no radio and the wrong IP.',
  'levels.monta-el-aula.title': 'Set up classroom 2.º B',
  'levels.monta-el-aula.brief':
    'Build the whole network: the switch, both PCs by cable, the laptop over WiFi and the line to the Internet.',
  'levels.reparto-de-direcciones.title': 'Sharing out the addresses',
  'levels.reparto-de-direcciones.brief':
    'Two laptops with manual IPs on the wrong networks and a phone that has not joined. Fix all three.',

  'levels.la-red-del-otro-aula.title': 'The other classroom network',
  'levels.la-red-del-otro-aula.brief':
    'The classroom next door uses another network: move the router to 192.168.5.1, set its DHCP range from 100 to 200 and give the laptop exactly 192.168.5.10.',
  'levels.el-aula-rotulada.title': 'The labelled classroom',
  'levels.el-aula-rotulada.brief':
    'Before sharing the network, give everything a name of its own: the router must be called Router-2B and the teacher PC, PC-Docente.',

  'levels.el-movil-del-fondo.title': 'The phone at the back',
  'levels.el-movil-del-fondo.brief':
    'The phone sits at the back of the classroom and the WiFi of the router does not reach it. Without moving the router or the phone, place a repeater between the two and join the phone to the WiFi.',

  // D75: the six challenges of S103, in its order and without touching the eleven before them.
  'levels.la-wifi-apagada.title': 'The WiFi is off',
  'levels.la-wifi-apagada.brief':
    'The laptop and the phone were joined to the WiFi, but the router has it switched off and neither can browse: switching it off unplugs every device. Switch it back on and reconnect the laptop and the phone.',
  'levels.mas-rapido-en-5ghz.title': 'Faster on 5 GHz',
  'levels.mas-rapido-en-5ghz.brief':
    'The laptop can browse, but it does so on 2.4 GHz: that band reaches further and runs slower. Move it closer to the router until it joins on 5 GHz, without moving the router.',
  'levels.dos-con-la-misma-ip.title': 'Two with the same IP',
  'levels.dos-con-la-misma-ip.brief':
    'Two desktop PCs carry the same hand-set IP, so neither of them can browse: two devices cannot wear the same address. Move one to automatic or give it a free IP.',
  'levels.el-repetidor-mal-puesto.title': 'The misplaced repeater',
  'levels.el-repetidor-mal-puesto.brief':
    'The repeater stands outside the reach of the router, so it never joins its network and the phone still has no network. Move the repeater: the router and the phone stay where they are.',
  'levels.se-acabaron-las-direcciones.title': 'Out of addresses',
  'levels.se-acabaron-las-direcciones.brief':
    'The DHCP range has only two addresses for the devices that ask for one, and the laptop carries a manual IP from another network: two faults at once. Widen the range and fix that IP.',
  'levels.la-casa-con-tres-averias.title': 'The house with three faults',
  'levels.la-casa-con-tres-averias.brief':
    'Three faults, one from each theme: the router WiFi is off, the phone is out of its reach and one desktop PC has the wrong gateway. Fix all three; the router and the phone do not move.',

  // D87 and S109: the three houses of «Proyectos». The devices of the plan do not move: they are
  // only configured, and what the student adds — the switch, the repeater, the cables — does move.
  'levels.el-piso-de-estudiantes.title': 'The students flat',
  'levels.el-piso-de-estudiantes.brief':
    'The fibre reaches the flat hall and the router already stands there, but nothing is plugged in. The walls of the flat weaken the WiFi: each one takes 20 % off 2,4 GHz and 35 % off 5 GHz, and only the doors let the signal through for free. The devices of the plan do not move: they are only configured. Connect the router to the Internet and bring the smart TV of the living room, the two laptops of the bedrooms and the phone of the kitchen onto the network.',
  'levels.la-casa-familiar.title': 'The family house',
  'levels.la-casa-familiar.brief':
    'The router sits in the living room, next to the smart TV and the console, and the study waits with two desktop PCs and the printer. The back bedroom is out of the reach of the WiFi: between the distance and the living-room wall, the signal does not arrive. The devices of the plan do not move: they are only configured. Wire the living room and the study and take the network to the bedroom.',
  'levels.la-casa-con-oficina.title': 'The house with an office',
  'levels.la-casa-con-oficina.brief':
    'Five desktop PCs — three in the office and one in each bedroom — for the four ports of the router, and the garden phone out of the reach of the WiFi. The walls of the house weaken the signal, and the office wall leaves the printer on 2,4 GHz, the band that goes through them best. The devices of the plan do not move: they are only configured. Build the network of the whole house.',
  // D109 and D111: the long house, with the router at one end and the back bedroom out of the
  // WiFi because of the walls and not because of the distance.
  'levels.la-casa-de-los-abuelos.title': "Grandparents' house",
  'levels.la-casa-de-los-abuelos.brief':
    'The house is long and the fibre comes in through the living room, at one end, where the router stands with the smart TV and the desktop PC. The walls weaken the WiFi: each one takes 20 % off 2,4 GHz and 35 % off 5 GHz, and only the doors let the signal through for free. The back bedroom is left without a network: the laptop is inside the reach of the router and loses it to the walls in between, and the phone to the distance. The devices of the plan do not move: they are only configured. Take the network to the bedroom with a well-placed repeater and decide what goes by cable: the desktop PC has no radio and the smart TV is better off on a cable.',
  // D109 and D112: the big flat, with a switch for the living room and the WiFi for the rooms.
  'levels.el-piso-compartido.title': 'The big shared flat',
  'levels.el-piso-compartido.brief':
    'A flat with a living room, a kitchen and three bedrooms, and twelve devices: in the living room, the router, five desktop PCs, the smart TV and the shared printer; in the bedrooms, a console, two laptops and a phone. The fibre reaches the living room, but nothing is plugged in. The four ports of the router are not enough for the five computers, so a switch is needed; the bedrooms live on the WiFi, and the walls leave the console of the first bedroom on 2,4 GHz, the band that goes through them best. The devices of the plan do not move: they are only configured. Build the network of the whole flat.',

  // D58: what each level is practised with, drafted from its brief and its goals.
  'levels.enchufa-portatil.learn':
    'Wiring a device up, and which one opens the way to the Internet.',
  'levels.falta-cable-internet.learn': 'Why the router needs its own cable to the Internet.',
  'levels.wifi-sin-enganchar.learn':
    'Joining the router WiFi, which is not the same as switching it on.',
  'levels.switch-del-aula.learn':
    'What a switch is for and how it shares the classroom cables.',
  'levels.ip-puesta-a-mano.learn':
    'A manual IP on the right network: same subnet and same gateway.',
  'levels.lio-de-cables.learn':
    'Cable or WiFi, and why the IP has to come from the same network.',
  'levels.monta-el-aula.learn':
    'Building a whole network: cable, WiFi, switch and the way out to the Internet.',
  'levels.reparto-de-direcciones.learn':
    'Telling a manual IP from DHCP and fixing two different networks.',
  'levels.la-red-del-otro-aula.learn':
    'Moving the router to another network and handing out its addresses.',
  'levels.el-aula-rotulada.learn':
    'Naming the devices so you can recognise them on the network.',
  'levels.el-movil-del-fondo.learn':
    'Extending the WiFi coverage with a repeater when the router does not reach.',
  'levels.la-wifi-apagada.learn':
    'Switching the router WiFi on and reconnecting each device: turning it off unplugs them all.',
  'levels.mas-rapido-en-5ghz.learn':
    'The two WiFi bands: 5 GHz is faster, but it does not reach as far.',
  'levels.dos-con-la-misma-ip.learn':
    'Telling a manual IP from the one DHCP hands out, and fixing a repeated IP.',
  'levels.el-repetidor-mal-puesto.learn':
    'A repeater only repeats while it stands inside the router coverage.',
  'levels.se-acabaron-las-direcciones.learn':
    'The DHCP range, and the addresses that do not belong to the subnet.',
  'levels.la-casa-con-tres-averias.learn':
    'Diagnosing several mixed faults, one from each theme, step by step.',

  // D87: what each house is practised with, in one line.
  'levels.el-piso-de-estudiantes.learn':
    'The fibre cable into the WAN, and choosing cable or WiFi in a whole flat.',
  'levels.la-casa-familiar.learn':
    'What goes by cable and what over WiFi, and placing a repeater on a real plan.',
  'levels.la-casa-con-oficina.learn':
    'That ports run out and a switch multiplies them, and planning the network of a whole house.',
  'levels.la-casa-de-los-abuelos.learn':
    'That walls take the WiFi away even when the distance reaches, and placing the repeater halfway.',
  'levels.el-piso-compartido.learn':
    'That the ports run out and a switch multiplies them, and sharing cable and WiFi across the rooms of a flat.',

  // D57: the dictionary of the menu, with every analogy of the panel.
  'dictionary.title': 'Network dictionary',
  // D73: the two titles of the lists an analogy carries, in the dictionary and in the «?».
  'analogy.pros': 'Advantages',
  'analogy.cons': 'Disadvantages',

  // D55: the welcome of the first visit, as artboard 04 draws it.
  'welcome.title': 'Welcome to Net-Lab',
  'welcome.lead':
    'Here you build a network like the one at home or at school and find out why a device does —or does not— reach the Internet.',
  'welcome.step1': '1. Place devices',
  'welcome.step1Text': 'A router, laptops, desktop PCs and phones.',
  'welcome.step2': '2. Connect them',
  'welcome.step2Text': 'By cable or over WiFi, like in real life.',
  'welcome.step3': '3. Reach the Internet',
  'welcome.step3Text': 'When something fails, we ask you why you think it is.',
  'welcome.firstChallenge': 'First challenge: {title}',
  'welcome.note':
    'It only appears the first time. You can see it again from «More options › How it works».',
  'welcome.startLevel1': 'Start level 1',
  'welcome.seeAllLevels': 'See every challenge',
  'welcome.freeLab': 'I would rather build my network freely',

  // Domain diagnostics (S22)
  'ethernet-disabled': 'Ethernet is switched off on this device.',
  'wifi-disabled': 'WiFi is switched off on this device.',
  'not-connected': 'This device is not connected to any network.',
  'router-wifi-off': 'WiFi is switched off on the router.',
  'out-of-coverage': 'This device is outside the WiFi coverage.',
  'dead-end-cable': 'This cable goes to {device}, which has no way out to the Internet.',
  'no-lease': 'The router has no free addresses left in its DHCP range.',
  'ip-outside-subnet': 'IP {ip} is not in the subnet {network}.0.',
  'ip-duplicate': 'IP {ip} is already in use by {device}.',
  'gateway-wrong': 'The gateway {gateway} is not the router address ({routerIp}).',
  'router-no-wan': 'The router is not connected to the Internet: the WAN cable is missing.',
  'router-no-wan-address': 'The router has no address on the WAN yet.',

  // The socratic diagnosis (S76–S80). The question and the blocked send carry no reason; the
  // short labels carry no parameter either, so the address, the port and the name of a device
  // only appear in the sentence of the reveal (S77, S80).
  'quiz.question': 'Why do you think it cannot reach the Internet?',
  'quiz.hintAction': 'Give me a hint',
  'quiz.hit': 'You got it!',
  'quiz.miss': 'Not that one',
  'quiz.reveal': 'This is the real problem:',
  'quiz.blockedSend':
    'The packet did not leave: {name} cannot reach the Internet. Take a guess at its diagnosis to see why.',

  // The twelve short labels of S77, one per code of the table above.
  'quiz.option.ethernet-disabled': 'The cable connection is switched off',
  'quiz.option.wifi-disabled': 'The WiFi is switched off',
  'quiz.option.not-connected': 'It is not connected to any network',
  'quiz.option.router-wifi-off': "The router's WiFi is switched off",
  'quiz.option.out-of-coverage': 'It is too far from the router: outside the WiFi coverage',
  'quiz.option.dead-end-cable': 'Its cable does not reach the router',
  'quiz.option.no-lease': 'It gets no address from the router',
  'quiz.option.ip-outside-subnet': 'Its IP is from another network',
  'quiz.option.ip-duplicate': 'Its IP is repeated',
  'quiz.option.gateway-wrong': 'Its gateway is wrong',
  'quiz.option.router-no-wan': 'The router has no line to the Internet',
  'quiz.option.router-no-wan-address': 'The router did not ask for its public address',

  // The twelve hints of S78: they point at where to look without naming the reason.
  'quiz.hint.ethernet-disabled': 'See whether this machine has its cable connection switched on.',
  'quiz.hint.wifi-disabled': 'The radio can be switched off too: see which connections are on.',
  'quiz.hint.not-connected': 'No path reaches the router: check the cables and the WiFi.',
  'quiz.hint.router-wifi-off': 'The problem may not be in this device: look at the router.',
  'quiz.hint.out-of-coverage': 'Look at the circles around the router: is this device inside one of them?',
  'quiz.hint.dead-end-cable': 'Follow the cable with your finger: where does it end?',
  'quiz.hint.no-lease': 'The router hands out addresses: is this device getting one?',
  'quiz.hint.ip-outside-subnet': 'Compare the first three numbers of the IP with the router ones.',
  'quiz.hint.ip-duplicate': 'Two devices cannot carry the same address.',
  'quiz.hint.gateway-wrong': 'The gateway has to be the one of the router.',
  'quiz.hint.router-no-wan': 'The router needs its own line to the Internet too.',
  'quiz.hint.router-no-wan-address':
    'The WAN cable is plugged in: what else does the router need to get out?',

  // Domain validation failures
  'internet-not-addable': 'The Internet node cannot be added.',
  'router-already-exists': 'The lab already has a router.',
  'router-ip-in-dhcp-range': 'The router address cannot be inside the DHCP range ({start}-{end}).',
  'name-empty': 'The name cannot be empty.',
  'device-missing': 'That device no longer exists.',
  'name-taken': 'A device called {name} already exists.',
  'name-too-long': 'The name cannot be longer than {max} characters.',
  'too-many-devices': 'A lab cannot hold more than {max} devices.',
  'internet-not-deletable': 'The Internet node cannot be deleted.',
  'self-connection': 'A device cannot be connected to itself.',
  'phone-no-cable': 'A phone takes no cable: it connects over WiFi only.',
  'port-missing': 'That port does not exist.',
  'port-occupied': 'That port is already taken.',
  'wan-not-router': 'That WAN port does not belong to a router.',
  'wan-only-internet': 'The WAN port only connects to the Internet node.',
  'internet-only-wan': 'The Internet node only connects to the WAN port of the router.',
  'cable-missing': 'That cable no longer exists.',
  'no-ethernet': 'This device has no Ethernet port.',
  'no-wifi': 'This device has no WiFi.',
  'no-wifi-network': 'There is no WiFi network available.',
  'no-router-yet': 'There is no router in the lab yet.',
  'invalid-ipv4': 'Type a valid IPv4 address, for example 192.168.1.1.',
  'router-ip-broadcast': 'The router address cannot end in .0 or .255.',
  'dhcp-range-outside-subnet': 'The range must be inside the subnet {network}.',
  'dhcp-range-includes-router': 'The range cannot include the router address ({routerIp}).',
  'dhcp-range-inverted': 'The last address must be greater than or equal to the first address.',
  'invalid-client-ipv4': 'Type a valid IPv4 address, for example 192.168.1.20.',
  'invalid-gateway': 'Type a valid gateway, for example 192.168.1.1.',
  'address-not-assignable': 'This device has no IP address.',
  // D120: the cable between two rooms needs a wall socket in each of them. `room` arrives as the
  // id of the room without one (or the sentinel of "outside every room"), which the interface
  // turns into the name of the catalogue (`room.*`) before it paints the sentence.
  'cable-no-socket':
    'You cannot run a cable from {from} to {to}: {room} has no wall socket. Connect it over WiFi.',

  // Case import and export (S57)
  'formato-invalido': 'The link does not contain a valid case. Check that you copied it in full.',
  'version-no-soportada': 'This case was created with another version of Net-Lab ({v}). This version cannot open it.',
  'esquema-invalido': 'The case is missing a value or has one Net-Lab does not accept: {campo}.',
  'demasiados-dispositivos': 'The case has {n} devices and the maximum is {max}.',
  'cable-invalido': 'There is a cable that cannot be connected: {detalle}',
  'payload-demasiado-grande': 'The link is too long to open ({n} characters, maximum {max}).',
};
