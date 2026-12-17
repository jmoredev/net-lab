import type { CaseMessageCode, DomainMessageCode } from '../domain/types';
import type { UiKey } from './types';

/**
 * Spanish dictionary (D22). This is the language the lab opens in (S37) and the one the
 * whole existing suite asserts, so every sentence here is copied from the screen as it
 * was before the catalogue existed: **not a comma changes** (S38).
 *
 * Values that interpolate something are templates with `{name}` placeholders, filled from
 * the raw `MessageParams` the domain already carries (D21). The Spanish texts of the
 * domain messages double as the internal fallback the domain returns (S40).
 */
export const ES: Record<UiKey | DomainMessageCode | CaseMessageCode, string> = {
  // Shell
  'app.title': 'Net-Lab — laboratorio de redes',
  'header.labGroup': 'Laboratorio',
  'header.loadExample': 'Cargar ejemplo',
  'case.label': 'Enunciado del caso',
  'case.untitled': 'Caso sin título',
  'case.by': 'Por {author}',
  // S140 y D132: el panel de la misión de un caso del docente y su aviso, con estrellas y sin ellas.
  'mission.panelTitle': 'Objetivos de la misión',
  'mission.done': '¡Misión cumplida!',
  'mission.doneStars': '¡Misión cumplida! Has conseguido {stars}.',
  // S137–S139 y D133: el constructor de objetivos del diálogo de exportar, con sus extras.
  'mission.goalsTitle': 'Objetivos',
  'mission.goalsHint':
    'Elige el tipo y el equipo, y añade el objetivo a la lista. El alumno verá estos objetivos como pasos.',
  'mission.designTitle': 'Buen diseño (opcional)',
  'mission.designHint': 'Objetivos que dan de 1 a 3 estrellas.',
  'mission.lockedTitle': 'Equipos fijos',
  'mission.lockedHint': 'Los equipos fijos no se pueden mover ni borrar.',
  'mission.materialTitle': 'Material (opcional)',
  'mission.materialHint': 'Si dejas los dos vacíos, no hay límite.',
  'mission.materialSwitch': 'Switches',
  'mission.materialRepeater': 'Repetidores',
  'mission.fieldKind': 'Tipo',
  'mission.fieldDevice': 'Equipo',
  'mission.fieldBand': 'Banda',
  'mission.fieldName': 'Nombre que tiene que tener',
  // D145: los cuatro controles del requisito de colocación.
  'mission.fieldDeviceKind': 'Tipo de equipo',
  'mission.fieldRoom': 'Habitación',
  'mission.fieldVia': 'Condición',
  'mission.fieldCount': 'Cantidad',
  'mission.add': 'Añadir',
  'mission.remove': 'Quitar',
  'mission.cap': 'Máximo {max}.',
  'mission.needGoal':
    'Los extras solo se exportan si hay al menos un objetivo: añade uno y se activarán.',
  'mission.noEligible': 'No hay ningún equipo que pueda cumplir este objetivo.',
  'mission.duplicate': 'Ese objetivo ya está en la lista.',
  'mission.droppedOne': 'Se ha quitado 1 objetivo porque su equipo ya no está en el laboratorio.',
  'mission.droppedMany':
    'Se han quitado {count} objetivos porque sus equipos ya no están en el laboratorio.',
  // S142 y D137: el aviso de un objetivo que las tomas de pared no dejan cumplir. `room` llega ya
  // escrito con el nombre de la habitación que no tiene toma (`roomName`, D120).
  'mission.needsMove':
    'Solo se puede cumplir si el alumno mueve un equipo: {room} no tiene toma de pared.',
  'mission.impossible': 'No se puede cumplir: {room} no tiene toma de pared.',
  // R3-001: la condici�n que el tipo de equipo no admite (un m�vil por cable, un PC por WiFi).
  'mission.impossibleVia': 'No se puede cumplir: ese tipo de equipo no admite esa condici�n.',
  // S138 y D145: los cinco tipos de objetivo y el requisito de colocación, con el nombre que
  // la tarjeta del diálogo enseña.
  'mission.kind.placed': 'Equipo en una habitación',
  'mission.kind.online': 'Llega a Internet',
  'mission.kind.wired-online': 'Navega por cable',
  'mission.kind.band-is': 'Navega por WiFi en una banda',
  'mission.kind.manual-online': 'Navega con IP manual',
  'mission.kind.device-named': 'Tiene un nombre concreto',
  // D145: las cuatro condiciones del requisito de colocación.
  'mission.via.online': 'llega a Internet',
  'mission.via.wired': 'por cable',
  'mission.via.wifi': 'por WiFi',
  'mission.via.5ghz': 'por WiFi en 5 GHz',
  // D143: el taller del docente sobre una de las cinco casas.
  'header.designProject': 'Diseñar proyecto',
  'project.dialogTitle': 'Diseñar proyecto',
  'project.dialogHint':
    'Elige una casa para empezar un proyecto libre: tendrás sus paredes, sus habitaciones y sus tomas, sin equipos salvo el router.',
  'header.clearLab': 'Vaciar laboratorio',
  'header.shareCase': 'Compartir caso',
  'header.submitSolution': 'Entregar solución',
  'header.editAsMission': 'Editar como misión nueva',
  'header.importCase': 'Abrir caso',
  // La barra del artboard 05 (D56): el resto de acciones vive detrás de este menú.
  'header.moreOptions': 'Más opciones',
  'header.menuHowItWorks': 'Cómo funciona',
  // S152, S153, D148 y D149: la hoja del enunciado que se imprime con el diálogo del navegador.
  'print.action': 'Enunciado en PDF',
  'print.hint': 'En el diálogo de impresión, elige «Guardar como PDF».',
  'print.sheetLabel': 'Enunciado para imprimir',
  'print.roomsTitle': 'Habitaciones',
  'banner.dismiss': 'Descartar',
  // D127 y S135: el aviso de una casa guardada antes de las tomas, cuando el cable que no puede
  // pasar entre habitaciones se ha quitado. En singular y en plural, con el recuento en el segundo.
  'banner.cablesRemovedOne': 'Se ha quitado 1 cable que no puede pasar entre habitaciones sin toma.',
  'banner.cablesRemovedMany': 'Se han quitado {count} cables que no pueden pasar entre habitaciones sin toma.',
  'confirm.loadExample': '¿Seguro que quieres cargar el ejemplo? Se quitarán todos los dispositivos y sus cables.',
  'confirm.clearLab': '¿Seguro que quieres vaciar el laboratorio? Se quitarán todos los dispositivos y sus cables.',

  // Export dialog (S50–S52)
  'export.title': 'Compartir el caso',
  'submit.title': 'Entregar solución',
  'submit.hint':
    'Comparte tu solución con el docente. La misión viaja tal cual: desde aquí no se puede cambiar.',
  'submit.fieldStudent': 'Tu nombre',
  'submit.needName': 'Escribe tu nombre para entregar la solución.',
  'submit.panelBy': 'Entrega de {student}',
  'export.hint':
    'Copia el enlace o descarga el fichero. Los tres campos son opcionales: si los dejas vacíos, se comparte solo el laboratorio.',
  'export.fieldTitle': 'Título',
  'export.fieldBrief': 'Consigna',
  'export.fieldAuthor': 'Autor',
  'export.linkLabel': 'Enlace del caso',
  'export.actionCopy': 'Copiar enlace',
  'export.actionDownload': 'Descargar .json',
  'export.copied': 'Enlace copiado.',
  'export.copyManual': 'No se pudo copiar solo. El enlace está seleccionado: pulsa Ctrl+C.',
  'export.downloaded': 'Descarga iniciada: {file}',
  // D147: «Entregar la casa vacía», la elección equipo a equipo y los avisos de los derivados.
  'emptyHouse.sectionLabel': 'Casa vacía',
  'emptyHouse.checkbox': 'Entregar la casa vacía',
  'emptyHouse.hint':
    'Elige qué equipos se quedan en el plano y cuáles tendrá que colocar el alumno. Los clientes que coloque el alumno se convierten en objetivos de colocación.',
  'emptyHouse.stay': 'Se queda',
  'emptyHouse.place': 'Lo coloca el alumno',
  'emptyHouse.offlineWarning': 'En tu montaje, {name} no llega a Internet.',
  'emptyHouse.outsideWarning':
    'En tu montaje, {name} está fuera de todas las habitaciones: no se ha creado ningún requisito.',
  'emptyHouse.overCapOne':
    'Se ha omitido 1 requisito derivado: la misión ya tiene el máximo de {max} objetivos.',
  'emptyHouse.overCapMany':
    'Se han omitido {count} requisitos derivados: la misión ya tiene el máximo de {max} objetivos.',

  // Import dialog (S53–S55)
  'import.title': 'Abrir un caso',
  'import.hint':
    'Pega el enlace, el código o el contenido del fichero .json. También puedes arrastrarlo aquí.',
  'import.fieldLabel': 'Enlace, código o fichero',
  'import.action': 'Abrir',
  'import.chooseFile': 'Elegir un fichero',
  'import.confirmReplace':
    'Esto reemplaza el laboratorio que tienes abierto. ¿Seguir?',
  'import.done': 'Caso abierto: {title}',
  'import.empty': 'Pega algo primero.',

  // Shared by both dialogs (S63)
  'dialog.close': 'Cerrar',

  // Language switcher (S36)
  'lang.switcher': 'Idioma',
  'lang.es': 'ES',
  'lang.en': 'ENG',

  // Palette (D45)
  'palette.label': 'Paleta de dispositivos',
  'palette.title': 'Añadir',
  'palette.taken': 'Ya hay uno',
  'palette.full': 'El laboratorio ya tiene {max} dispositivos.',
  'palette.hint': 'Pulsa un dispositivo para añadirlo o arrástralo al lienzo.',
  'palette.trashHint': 'Suelta aquí para eliminar',
  'palette.aboutSwitch': 'Más enchufes de cable',
  'palette.aboutLaptop': 'Cable o WiFi',
  'palette.aboutDesktop': 'Solo por cable',
  'palette.aboutPhone': 'Solo por WiFi',
  'palette.aboutRepeater': 'Amplía la WiFi del router hasta donde no llega.',
  // D86: la ayuda de los tres equipos de la casa (S107).
  'palette.aboutTv': 'Cable o WiFi.',
  'palette.aboutConsole': 'Cable o WiFi; mejor por cable.',
  'palette.aboutPrinter': 'WiFi o cable; la comparte toda la casa.',

  // Device kinds: the names of the palette and the names a device is born with (D44, D45).
  'kind.router': 'Router',
  'kind.switch': 'Switch',
  'kind.laptop': 'Portátil',
  'kind.desktop': 'Ordenador',
  'kind.phone': 'Móvil',
  'kind.repeater': 'Repetidor WiFi',
  // D86: los tres equipos de la casa; su nombre de tipo es también el de sus equipos.
  'kind.tv': 'Smart TV',
  'kind.console': 'Consola',
  'kind.printer': 'Impresora',
  'kind.internet': 'Internet',
  // D67: el nombre del tipo y la palabra con la que nacen sus equipos no son la misma.
  'name.repeater': 'Repetidor',
  // D93: la palabra con la que un proyecto compone el nombre de la impresora de la oficina:
  // «Impresora-Oficina». El dominio la recibe con los demás nombres, nunca la lee de aquí.
  'name.office': 'Oficina',

  // Canvas
  'canvas.zone': 'Lienzo',
  'canvas.description':
    'Lienzo del laboratorio de redes: arrastra los dispositivos para colocarlos y pulsa uno para abrir su panel',
  'canvas.emptyTitle': 'Solo está Internet: monta tu red.',
  'canvas.emptyHint':
    'Pulsa «Router» en «Añadir» para empezar; después añade un portátil y conéctalo.',
  'canvas.sending': 'Enviando un paquete de {from} a {to}',
  'canvas.unknownDevice': 'un dispositivo',
  'canvas.cableBetween': 'Cable entre {from} y {to}',
  'canvas.portLabel': '{device}, {port}',
  'canvas.deleteCable': 'Eliminar el cable seleccionado',
  'canvas.wifiOnline': 'WiFi conectado',
  'canvas.wifiOff': 'WiFi desactivado',
  'canvas.wifiDisconnected': 'WiFi sin conectar',
  // S133: el nombre de una toma de pared, escrito en su placa.
  'canvas.wallSocket': 'Toma de pared',
  // D60: la etiqueta bajo cada equipo lleva el símbolo y la palabra, nunca solo el color.
  'canvas.tagOnline': '✓ Navega',
  'canvas.tagOffline': '✕ Sin Internet',
  // D60: el nombre accesible del equipo dice también su estado.
  'canvas.statusWordOnline': 'navega',
  'canvas.statusWordOffline': 'sin Internet',
  'canvas.deviceStatus': '{device}, {status}',
  // D59: la etiqueta flotante de un enchufe, libre u ocupado.
  'canvas.portFree': '{port} · libre',
  'canvas.portOccupied': 'Ocupado por {device}',
  // D84: el nombre accesible del candado de un equipo fijo del plano.
  'canvas.fixed': 'Fijo',
  // D120: el nombre con el que se nombra una habitación cuando su plano no está en pantalla, y
  // el espacio de lo que queda fuera de todas las habitaciones (D119).
  'cables.outsideRooms': 'el exterior',
  'cables.unknownRoom': 'esa habitación',
  // Zoom y desplazamiento del lienzo (D97, D96): el grupo de una esquina, sus tres acciones y
  // el porcentaje que se anuncia sin interrumpir.
  'canvas.zoomGroup': 'Zoom del lienzo',
  'canvas.zoomOut': 'Alejar',
  'canvas.zoomIn': 'Acercar',
  'canvas.zoomFit': 'Ajustar',
  'canvas.zoomFitLabel': 'Ajustar al espacio',
  'canvas.zoomPercent': '{percent} %',
  // D98: el nombre accesible del botón de la mano, que convierte el arrastre en desplazamiento.
  'canvas.pan': 'Mover el plano',

  // Las habitaciones del plano de un proyecto (D85): claves del catálogo, no literales.
  'room.entrada': 'Entrada',
  'room.salon': 'Salón',
  'room.cocina': 'Cocina',
  'room.dormitorio': 'Dormitorio',
  'room.estudio': 'Estudio',
  'room.oficina': 'Oficina',
  'room.bano': 'Baño',
  'room.jardin': 'Jardín',
  // D109: el pasillo largo de la casa de los abuelos y su galería.
  'room.pasillo': 'Pasillo',
  'room.galeria': 'Galería',
  // T4 de S125: el cuarto vacío de la fila de abajo, que ya no se llama como el dormitorio de la
  // lección para que nadie apunte al sitio equivocado.
  'room.invitados': 'Cuarto de invitados',

  // Las dos bandas del WiFi (D69, D65): el rótulo del círculo y la fila del panel dicen lo mismo.
  'band.24': '2,4 GHz',
  'band.5': '5 GHz',

  // Shared state words
  'status.online': 'Con salida a Internet',
  'status.offline': 'Sin salida a Internet',

  // Device panel (D47)
  'panel.label': 'Panel del dispositivo seleccionado',
  'panel.internetFixed': 'El nodo Internet está fijo: no se puede mover ni eliminar.',
  // D84: lo mismo para los equipos que fija un nivel de «Proyectos».
  'panel.fixedNote':
    'Este equipo está fijo en el plano: puedes configurarlo, pero no moverlo ni eliminarlo.',
  'panel.connections': '¿Cómo se conecta?',
  'panel.address': 'Su dirección en la red',
  'panel.configuration': 'Configuración',
  'panel.details': 'Detalles técnicos',
  'panel.ports': 'Puertos',
  'panel.phoneNoCable': 'Un móvil no admite cable: solo se conecta por WiFi.',
  'panel.connectByCable': 'Conectar por cable',
  // D52: cablear con clics. La pregunta del destino, los enchufes libres que quedan en cada
  // equipo, la pista de que se usa el primero y la fila de un cable ya puesto.
  'panel.byCable': 'Con cable',
  'panel.byWifi': 'Por WiFi',
  'panel.plugInto': '¿A qué equipo lo enchufas?',
  'panel.freeSocketOne': '1 enchufe libre',
  'panel.freeSockets': '{count} enchufes libres',
  'panel.plugHint': 'Se usa el primer enchufe libre. Puedes cambiarlo en «Detalles técnicos».',
  'panel.pluggedInto': 'Enchufado a {device} · {port}',
  // El nombre accesible del botón de un equipo: el nombre y los enchufes que le quedan (D52).
  'panel.cableTarget': '{device} · {sockets}',
  'panel.cables': 'Cables',
  'panel.send': 'Enviar un paquete de prueba',
  'panel.noTargets': 'No hay ningún otro dispositivo al que enviar.',
  'panel.allConcepts': 'Todos los conceptos',
  // D65 y D67: la banda y el emisor del enlace de un equipo, y el repetidor sin unir.
  'panel.wifiBand': 'Conectado por {band} al {device}',
  'panel.repeaterUplink': 'Unido al {device} por {band}',
  'panel.repeaterOutside': 'Fuera de la cobertura del router',
  // D106: la línea de la banda añade las paredes que atraviesa la señal.
  'panel.wallsOne': ', a través de 1 pared',
  'panel.wallsMany': ', a través de {count} paredes',

  // The glossary of the panel (D46): the question of the «?» and the term it asks about.
  'glossary.question': '¿Qué es {term}?',
  'glossary.ip': 'la IP',
  'glossary.mac': 'la MAC',
  'glossary.dhcp': 'DHCP',
  'glossary.gateway': 'la puerta de enlace',
  'glossary.wifi': 'la WiFi',
  'glossary.cable': 'el cable frente a la WiFi',
  // D73: las dos bandas llevan su propia «?», con sus ventajas y sus desventajas.
  'glossary.band24': 'la banda de 2,4 GHz',
  'glossary.band5': 'la banda de 5 GHz',

  // Fields
  'field.name': 'Nombre',
  'field.mac': 'MAC',
  'field.ip': 'IP',
  'field.gateway': 'Puerta de enlace',
  'field.internet': 'Internet',
  'field.ethernet': 'Cable activado',
  'field.wifi': 'WiFi',
  'field.ipAddress': 'Dirección IP',
  'field.manualIp': 'IP manual',
  'field.routerLanIp': 'Dirección LAN del router',
  'field.wanAddress': 'Dirección WAN',
  'field.noConnection': 'Sin conexión',
  'field.dhcpStart': 'Rango DHCP: desde',
  'field.dhcpEnd': 'Rango DHCP: hasta',
  'field.destination': 'Destino',

  // Ports
  'port.lan': 'LAN {number}',
  'port.numbered': 'Puerto {number}',
  'port.wan': 'WAN',
  'port.ethernet': 'Ethernet',
  'port.occupied': 'Ocupado por {device}',
  'port.free': 'Libre',

  // Addressing mode
  'mode.dhcp': 'Automática (DHCP)',
  'mode.manual': 'Manual',

  // Actions
  'action.connectWifi': 'Conectar por WiFi',
  'action.disconnectWifi': 'Desconectar de la WiFi',
  'action.unplug': 'Desenchufar',
  'action.disconnect': 'Desconectar',
  'action.send': 'Enviar',
  'action.deleteDevice': 'Eliminar dispositivo',
  // Deshacer y rehacer de la barra: la misma acción que sus atajos (S83, S85).
  'action.undo': 'Deshacer',
  'action.redo': 'Rehacer',

  // No route at all (S23)
  'send.noRoute': 'No hay ningún camino hasta {name}.',
  'send.unknownDestination': 'el destino',

  // Levels (S71): the «Desafíos» entry, its selector, the goal panel and its banner, then the
  // ten levels of S72 and S74 with one title and one brief each. The goal lines are templates:
  // the panel fills `{name}` with the device the level asks about.
  'levels.action': 'Desafíos',
  'levels.selectorTitle': 'Desafíos',
  'levels.selectorHint': 'Elige un nivel: puedes saltar al que quieras y retomarlo otro día.',
  'levels.resume': 'Seguir por aquí',
  'levels.completedBadge': 'Superado',
  // S75: la dificultad de cada nivel, siempre como palabra; el color solo la refuerza.
  'levels.difficultyEasy': 'Fácil',
  'levels.difficultyMedium': 'Medio',
  'levels.difficultyHard': 'Difícil',
  // S102, D81 y D88: el filtro del selector. Las tres palabras son las de la insignia; «Todos»
  // es el botón neutro, el que empieza pulsado al abrir el diálogo, y «Proyectos» el que muestra
  // las tres casas de S109.
  'levels.filterLabel': 'Filtrar por dificultad',
  'levels.filterAll': 'Todos',
  'levels.filterProjects': 'Proyectos',
  // D88: la etiqueta de una tarjeta de proyecto, al lado de su dificultad.
  'levels.projectTag': 'Proyecto',
  'levels.goalOnline': '{name} llega a Internet',
  'levels.goalManualOnline': '{name} navega con su IP manual',
  // S73: los tres objetivos de configuración concreta, con los parámetros que el panel rellena.
  'levels.goalAddressIs': '{name} navega exactamente con la IP {ip} y puerta de enlace {gateway}',
  'levels.goalRouterNetwork': 'La red del router es {ip} y su rango DHCP va de {start} a {end}',
  'levels.goalDeviceNamed': '{name} pasa a llamarse {target}',
  // D71: el objetivo que pide que los equipos no se muevan, con la lista de sus nombres, y la
  // conjunción con la que el panel une esa lista («Router y Móvil-1»).
  'levels.goalStaysPut': '{names} siguen en su sitio',
  'levels.namesJoin': '{names} y {next}',
  // D77: el objetivo que pide una banda de la WiFi, con la palabra que el catálogo ya tiene.
  'levels.goalBandIs': '{name} navega por {band}',
  // D82: el objetivo que pide qué emisor da la WiFi a un equipo.
  'levels.goalWifiVia': '{name} navega por la WiFi de {emitter}',
  // D90: el objetivo de buen diseño que pide navegar por cable y no por la WiFi.
  'levels.goalWiredOnline': '{name} navega por cable',
  // D145: un requisito de colocación, con el equipo, la habitación y la condición ya escritos.
  'levels.goalPlaced': '{device} {room} {condition}',
  'placed.device.laptop.one': 'Un portátil',
  'placed.device.laptop.many': '{count} portátiles',
  'placed.device.desktop.one': 'Un ordenador',
  'placed.device.desktop.many': '{count} ordenadores',
  'placed.device.phone.one': 'Un móvil',
  'placed.device.phone.many': '{count} móviles',
  'placed.device.tv.one': 'Una Smart TV',
  'placed.device.tv.many': '{count} Smart TV',
  'placed.device.console.one': 'Una consola',
  'placed.device.console.many': '{count} consolas',
  'placed.device.printer.one': 'Una impresora',
  'placed.device.printer.many': '{count} impresoras',
  'placed.via.online.one': 'que llegue a Internet',
  'placed.via.online.many': 'que lleguen a Internet',
  'placed.via.wired.one.m': 'conectado por cable',
  'placed.via.wired.one.f': 'conectada por cable',
  'placed.via.wired.many.m': 'conectados por cable',
  'placed.via.wired.many.f': 'conectadas por cable',
  'placed.via.wifi.one.m': 'conectado por WiFi',
  'placed.via.wifi.one.f': 'conectada por WiFi',
  'placed.via.wifi.many.m': 'conectados por WiFi',
  'placed.via.wifi.many.f': 'conectadas por WiFi',
  'placed.via.5ghz.one.m': 'conectado por WiFi en 5 GHz',
  'placed.via.5ghz.one.f': 'conectada por WiFi en 5 GHz',
  'placed.via.5ghz.many.m': 'conectados por WiFi en 5 GHz',
  'placed.via.5ghz.many.f': 'conectadas por WiFi en 5 GHz',
  'placed.room.entrada': 'en la entrada',
  'placed.room.salon': 'en el salón',
  'placed.room.cocina': 'en la cocina',
  'placed.room.dormitorio': 'en el dormitorio',
  'placed.room.estudio': 'en el estudio',
  'placed.room.oficina': 'en la oficina',
  'placed.room.bano': 'en el baño',
  'placed.room.jardin': 'en el jardín',
  'placed.room.pasillo': 'en el pasillo',
  'placed.room.galeria': 'en la galería',
  'placed.room.invitados': 'en el cuarto de invitados',
  'placed.room.unknown': 'en esa habitación',
  // S111, S112 y D94: la sección «Buen diseño» de un proyecto y su marca de opcional.
  'levels.designTitle': 'Buen diseño',
  'levels.designOptional': 'Opcional',
  // D94: el material que una casa permite añadir. Los dos plurales y el caso de no permitir
  // ninguno se escriben enteros, sin un cero delante de un sustantivo. Una casa que no permite
  // ninguno de una clase lo dice en vez de callarlo (R3-001): la 19 no admite switches.
  'levels.materialLine': 'Como mucho {material}',
  'levels.materialNone': 'Sin switches ni repetidores',
  'levels.materialWithoutSwitches': 'Sin switches y como mucho {material}',
  'levels.materialWithoutRepeaters': 'Como mucho {material} y sin repetidores',
  'levels.materialSwitchOne': '1 switch',
  'levels.materialSwitches': '{count} switches',
  'levels.materialRepeaterOne': '1 repetidor',
  'levels.materialRepeaters': '{count} repetidores',
  // D94: las estrellas siempre llevan texto: el símbolo solo nunca es la respuesta.
  'levels.starsLabel': '{stars} de 3 estrellas',
  // D94: el aviso de un proyecto superado dice las estrellas y lo que falta para la siguiente.
  'levels.doneStars': '¡Nivel superado! Has conseguido {stars}.',
  'levels.nextStarDesign': 'Para la siguiente estrella, cumple los objetivos de «Buen diseño».',
  'levels.nextStarMaterial': 'Para la siguiente estrella, no añadas switches ni repetidores de más.',
  // The state of a goal, said out loud: colour alone never reaches a screen reader (S69).
  'levels.goalMet': 'Conseguido',
  // D58: el primer objetivo pendiente es el sitio del alumnado, y se dice con palabras.
  'levels.goalNow': 'Estás aquí',
  'levels.goalPending': 'Pendiente',
  'levels.panelTitle': 'Objetivos del nivel',
  // D95: la cabecera de una fila dice cuántos objetivos obligatorios hay hechos, y los dos
  // botones pliegan el enunciado y el panel entero hasta esa fila.
  'levels.progress': '{done}/{total} objetivos',
  'levels.showBrief': 'Ver enunciado',
  'levels.hideBrief': 'Ocultar enunciado',
  'levels.collapse': 'Plegar',
  'levels.expand': 'Desplegar',
  // D58: la línea de qué se practica en cada nivel, para la franja y para la tarjeta.
  'levels.learnLine': 'Qué vas a practicar: {text}',
  'levels.done': '¡Nivel superado!',
  'levels.next': 'Siguiente nivel',
  'levels.backToLevels': 'Volver a los niveles',
  'levels.finishedAll': 'Has completado todos los niveles.',

  'levels.enchufa-portatil.title': 'Enchufa el portátil',
  'levels.enchufa-portatil.brief':
    'El portátil no tiene ningún cable. Conéctalo al router para que llegue a Internet.',
  'levels.falta-cable-internet.title': 'Falta el cable a Internet',
  'levels.falta-cable-internet.brief':
    'La red local está bien montada, pero el router no llega a Internet. Revisa sus conexiones.',
  'levels.wifi-sin-enganchar.title': 'WiFi sin enganchar',
  'levels.wifi-sin-enganchar.brief':
    'El portátil tiene la WiFi encendida pero no se ha unido a la red del router.',
  'levels.switch-del-aula.title': 'El switch del aula',
  'levels.switch-del-aula.brief':
    'Cablea los tres PCs al switch y el switch al router para que toda la clase navegue.',
  'levels.ip-puesta-a-mano.title': 'La IP puesta a mano',
  'levels.ip-puesta-a-mano.brief':
    'El portátil tiene una IP manual de otra red. Corrígela para que navegue, sin cambiar a DHCP.',
  'levels.lio-de-cables.title': 'Un lío de cables',
  'levels.lio-de-cables.brief':
    'Tres dispositivos y tres problemas distintos: sin cable, sin radio y con la IP equivocada.',
  'levels.monta-el-aula.title': 'Monta el aula de 2.º B',
  'levels.monta-el-aula.brief':
    'Monta la red completa: el switch, los dos PCs por cable, el portátil por WiFi y la línea a Internet.',
  'levels.reparto-de-direcciones.title': 'El reparto de direcciones',
  'levels.reparto-de-direcciones.brief':
    'Dos portátiles con IP manual en redes equivocadas y un móvil sin unirse. Arregla los tres.',

  'levels.la-red-del-otro-aula.title': 'La red del otro aula',
  'levels.la-red-del-otro-aula.brief':
    'El aula de al lado usa otra red: pasa el router a 192.168.5.1, ajusta su rango DHCP de la 100 a la 200 y dale al portátil exactamente la 192.168.5.10.',
  'levels.el-aula-rotulada.title': 'El aula rotulada',
  'levels.el-aula-rotulada.brief':
    'Antes de compartir la red, pon nombres propios: el router debe llamarse Router-2B y el PC del docente, PC-Docente.',

  'levels.el-movil-del-fondo.title': 'El móvil del fondo',
  'levels.el-movil-del-fondo.brief':
    'El móvil está al fondo del aula y la WiFi del router no llega hasta él. Sin mover el router ni el móvil, coloca un repetidor entre los dos y une el móvil a la WiFi.',

  // D75: los seis desafíos de S103, en su orden y sin tocar los once anteriores.
  'levels.la-wifi-apagada.title': 'La WiFi apagada',
  'levels.la-wifi-apagada.brief':
    'El portátil y el móvil estaban conectados por WiFi, pero el router la tiene apagada y ninguno navega: apagarla desengancha a todos los equipos. Enciéndela y vuelve a conectar el portátil y el móvil.',
  'levels.mas-rapido-en-5ghz.title': 'Más rápido en 5 GHz',
  'levels.mas-rapido-en-5ghz.brief':
    'El portátil navega, pero lo hace por 2,4 GHz: esa banda llega más lejos y va más lenta. Acércalo al router hasta que se conecte por 5 GHz, sin mover el router.',
  'levels.dos-con-la-misma-ip.title': 'Dos con la misma IP',
  'levels.dos-con-la-misma-ip.brief':
    'Dos ordenadores llevan la misma IP puesta a mano, así que ninguno navega: dos equipos no pueden tener la misma dirección. Pasa uno a automática o dale una IP libre.',
  'levels.el-repetidor-mal-puesto.title': 'El repetidor mal puesto',
  'levels.el-repetidor-mal-puesto.brief':
    'El repetidor está fuera del alcance del router, así que no se une a su red y el móvil sigue sin red. Mueve el repetidor: el router y el móvil se quedan donde están.',
  'levels.se-acabaron-las-direcciones.title': 'Se acabaron las direcciones',
  'levels.se-acabaron-las-direcciones.brief':
    'El rango del DHCP tiene solo dos direcciones para los equipos que las piden, y el portátil lleva una IP manual de otra red: hay dos fallos a la vez. Amplía el rango y corrige esa IP.',
  'levels.la-casa-con-tres-averias.title': 'La casa con tres averías',
  'levels.la-casa-con-tres-averias.brief':
    'Tres fallos, uno de cada tema: la WiFi del router está apagada, el móvil está fuera de su alcance y un ordenador tiene mal la puerta de enlace. Arréglalos todos; el router y el móvil no se mueven.',

  // D87 y S109: las tres casas de «Proyectos». Los equipos del plano no se mueven: solo se
  // configuran, y lo que añade el alumnado —el switch, el repetidor, los cables— sí se mueve.
  'levels.el-piso-de-estudiantes.title': 'El piso de estudiantes',
  'levels.el-piso-de-estudiantes.brief':
    'La fibra llega a la entrada del piso y el router ya está allí, pero no hay nada enchufado. Las paredes del piso restan alcance a la WiFi: cada una se lleva un 20 % del 2,4 GHz y un 35 % del 5 GHz, y solo las puertas dejan pasar la señal sin coste. Los equipos del plano no se mueven: solo se configuran. Conecta el router a Internet y lleva a la red la Smart TV del salón, los dos portátiles de los dormitorios y el móvil de la cocina.',
  'levels.la-casa-familiar.title': 'La casa familiar',
  'levels.la-casa-familiar.brief':
    'El router está en el salón, junto a la Smart TV y la consola, y en el estudio esperan dos PCs de sobremesa y la impresora. El dormitorio del fondo queda fuera del alcance de la WiFi: entre la distancia y la pared del salón, la señal no llega. Los equipos del plano no se mueven: solo se configuran. Conecta el salón y el estudio y lleva la red al dormitorio.',
  'levels.la-casa-con-oficina.title': 'La casa con oficina',
  'levels.la-casa-con-oficina.brief':
    'Cinco PCs de sobremesa —tres en la oficina y uno en cada dormitorio— para los cuatro puertos del router, y el móvil del jardín fuera del alcance de la WiFi. Las paredes de la casa restan alcance, y la pared de la oficina deja la impresora en 2,4 GHz, que es la banda que mejor las atraviesa. Los equipos del plano no se mueven: solo se configuran. Monta la red de toda la casa.',
  // D109 y D111: la casa alargada, con el router en un extremo y el dormitorio del fondo fuera de
  // la WiFi por las paredes y no por la distancia.
  'levels.la-casa-de-los-abuelos.title': 'La casa de los abuelos',
  'levels.la-casa-de-los-abuelos.brief':
    'La casa es larga y la fibra entra por el salón, en un extremo, donde está el router con la Smart TV y el ordenador de sobremesa. Las paredes restan alcance a la WiFi: cada una se lleva un 20 % del 2,4 GHz y un 35 % del 5 GHz, y solo las puertas dejan pasar la señal sin coste. El dormitorio del fondo se queda sin red: el portátil está dentro del alcance del router y lo pierde por las paredes que hay por medio, y el móvil, por la distancia. Los equipos del plano no se mueven: solo se configuran. Lleva la red al dormitorio con un repetidor bien puesto y decide qué va por cable: el ordenador no tiene radio y la Smart TV va mejor por cable.',
  // D109 y D112: el piso grande, con un switch para el salón y la WiFi para los cuartos.
  'levels.el-piso-compartido.title': 'El piso compartido grande',
  'levels.el-piso-compartido.brief':
    'Un piso con un salón, una cocina y tres dormitorios, y doce equipos: en el salón, el router, cinco ordenadores de sobremesa, la Smart TV y la impresora compartida; en los dormitorios, una consola, dos portátiles y un móvil. La fibra llega al salón, pero no hay nada enchufado. Los cuatro puertos del router no dan para los cinco ordenadores, así que hace falta un switch; los dormitorios van por WiFi, y las paredes dejan la consola del primer cuarto en 2,4 GHz, que es la banda que mejor las atraviesa. Los equipos del plano no se mueven: solo se configuran. Monta la red de todo el piso.',

  // D58: qué se practica en cada nivel, redactado a partir de su consigna y sus objetivos.
  'levels.enchufa-portatil.learn':
    'A conectar un equipo con cable y quién da salida a Internet.',
  'levels.falta-cable-internet.learn':
    'Por qué el router necesita su propio cable a Internet.',
  'levels.wifi-sin-enganchar.learn':
    'A unirse a la WiFi del router, que no es lo mismo que encenderla.',
  'levels.switch-del-aula.learn':
    'Para qué sirve un switch y cómo reparte los cables del aula.',
  'levels.ip-puesta-a-mano.learn':
    'Una IP manual de la red correcta: misma subred y misma puerta de enlace.',
  'levels.lio-de-cables.learn':
    'Cable o WiFi, y por qué la IP tiene que ser de la misma red.',
  'levels.monta-el-aula.learn':
    'A montar una red entera: cable, WiFi, switch y salida a Internet.',
  'levels.reparto-de-direcciones.learn':
    'A distinguir IP manual de DHCP y a corregir dos redes distintas.',
  'levels.la-red-del-otro-aula.learn':
    'A cambiar la red del router y a repartir direcciones de esa red.',
  'levels.el-aula-rotulada.learn':
    'A poner nombres a los equipos para reconocerlos en la red.',
  'levels.el-movil-del-fondo.learn':
    'A ampliar la cobertura WiFi con un repetidor cuando el router no llega.',
  'levels.la-wifi-apagada.learn':
    'A encender la WiFi del router y a volver a conectar cada equipo: apagarla los desengancha a todos.',
  'levels.mas-rapido-en-5ghz.learn':
    'Las dos bandas de la WiFi: la de 5 GHz es más rápida, pero llega menos lejos.',
  'levels.dos-con-la-misma-ip.learn':
    'A distinguir una IP manual de la que reparte el DHCP y a arreglar una IP repetida.',
  'levels.el-repetidor-mal-puesto.learn':
    'Que un repetidor solo repite si está dentro de la cobertura del router.',
  'levels.se-acabaron-las-direcciones.learn':
    'El rango del DHCP y las direcciones que no pertenecen a la subred.',
  'levels.la-casa-con-tres-averias.learn':
    'A diagnosticar varios fallos mezclados, uno de cada tema, paso a paso.',

  // D87: qué se practica en cada casa, en una línea.
  'levels.el-piso-de-estudiantes.learn':
    'El cable de la fibra al WAN y a elegir entre cable y WiFi en una casa entera.',
  'levels.la-casa-familiar.learn':
    'Qué va por cable y qué por WiFi, y a colocar un repetidor en un plano real.',
  'levels.la-casa-con-oficina.learn':
    'Que se acaban los puertos y un switch los multiplica, y a planificar toda la red de una casa.',
  'levels.la-casa-de-los-abuelos.learn':
    'Que las paredes quitan la WiFi aunque la distancia llegue, y a colocar el repetidor a mitad de la casa.',
  'levels.el-piso-compartido.learn':
    'Que los puertos se acaban y un switch los multiplica, y a repartir cable y WiFi por las habitaciones de un piso.',

  // D57: el diccionario del menú, con todas las analogías del panel.
  'dictionary.title': 'Diccionario de redes',
  // D73: los dos rótulos de las listas de una analogía, en el diccionario y en la «?» del panel.
  'analogy.pros': 'Ventajas',
  'analogy.cons': 'Desventajas',

  // D55: la bienvenida de la primera visita, tal como la dibuja el artboard 04.
  'welcome.title': 'Te damos la bienvenida a Net-Lab',
  'welcome.lead':
    'Aquí montas una red como la de tu casa o tu instituto y descubres por qué un equipo llega —o no— a Internet.',
  'welcome.step1': '1. Coloca equipos',
  'welcome.step1Text': 'Un router, portátiles, ordenadores y móviles.',
  'welcome.step2': '2. Conéctalos',
  'welcome.step2Text': 'Con cable o por WiFi, como en la vida real.',
  'welcome.step3': '3. Llega a Internet',
  'welcome.step3Text': 'Si algo falla, te preguntamos por qué crees que es.',
  'welcome.firstChallenge': 'Primer desafío: {title}',
  'welcome.note':
    'Solo aparece la primera vez. Puedes volver a verla desde «Más opciones › Cómo funciona».',
  'welcome.startLevel1': 'Empezar el nivel 1',
  'welcome.seeAllLevels': 'Ver todos los desafíos',
  'welcome.freeLab': 'Prefiero montar mi red libremente',

  // Domain diagnostics (S22): the twelve rows of the diagnosis table.
  'ethernet-disabled': 'La conexión Ethernet está desactivada en este dispositivo.',
  'wifi-disabled': 'La conexión WiFi está desactivada en este dispositivo.',
  'not-connected': 'Este dispositivo no está conectado a ninguna red.',
  'router-wifi-off': 'El WiFi del router está desactivado.',
  'out-of-coverage': 'Este dispositivo está fuera de la cobertura WiFi.',
  'dead-end-cable': 'Este cable va a {device}, que no da salida a Internet.',
  'no-lease': 'El router no tiene direcciones libres en su rango DHCP.',
  'ip-outside-subnet': 'La IP {ip} no pertenece a la subred {network}.0.',
  'ip-duplicate': 'La IP {ip} ya está en uso por {device}.',
  'gateway-wrong': 'La puerta de enlace {gateway} no es la del router ({routerIp}).',
  'router-no-wan': 'El router no está conectado a Internet: falta el cable WAN.',
  'router-no-wan-address': 'El router aún no tiene dirección en la WAN.',

  // The socratic diagnosis (S76–S80). The question and the blocked send carry no reason; the
  // short labels carry no parameter either, so the address, the port and the name of a device
  // only appear in the sentence of the reveal (S77, S80).
  'quiz.question': '¿Por qué crees que no llega a internet?',
  'quiz.hintAction': 'Dame una pista',
  'quiz.hit': '¡Has acertado!',
  'quiz.miss': 'No era eso',
  'quiz.reveal': 'Este es el problema real:',
  'quiz.blockedSend':
    'El paquete no salió: {name} no llega a internet. Arriesga su diagnóstico para ver por qué.',

  // The twelve short labels of S77, one per code of the table above.
  'quiz.option.ethernet-disabled': 'La conexión por cable está desactivada',
  'quiz.option.wifi-disabled': 'El WiFi está apagado',
  'quiz.option.not-connected': 'No está conectado a ninguna red',
  'quiz.option.router-wifi-off': 'El WiFi del router está apagado',
  'quiz.option.out-of-coverage': 'Está demasiado lejos del router: fuera de la cobertura WiFi',
  'quiz.option.dead-end-cable': 'Su cable no llega al router',
  'quiz.option.no-lease': 'No recibe dirección del router',
  'quiz.option.ip-outside-subnet': 'Su IP es de otra red',
  'quiz.option.ip-duplicate': 'Su IP está repetida',
  'quiz.option.gateway-wrong': 'Su puerta de enlace está mal',
  'quiz.option.router-no-wan': 'El router no tiene línea a Internet',
  'quiz.option.router-no-wan-address': 'El router no pidió su dirección pública',

  // The twelve hints of S78: they point at where to look without naming the reason.
  'quiz.hint.ethernet-disabled': 'Mira si este equipo tiene la conexión por cable activada.',
  'quiz.hint.wifi-disabled':
    'La radio también se puede apagar: mira qué conexiones tiene encendidas.',
  'quiz.hint.not-connected': 'Ningún camino llega al router: mira cables y WiFi.',
  'quiz.hint.router-wifi-off': 'El problema puede no estar en este equipo: mira el router.',
  'quiz.hint.out-of-coverage': 'Mira los círculos alrededor del router: ¿está este equipo dentro de alguno?',
  'quiz.hint.dead-end-cable': 'Sigue el cable con el dedo: ¿a dónde termina?',
  'quiz.hint.no-lease': 'El router reparte direcciones: ¿le está tocando una a este equipo?',
  'quiz.hint.ip-outside-subnet': 'Compara los tres primeros números de la IP con los del router.',
  'quiz.hint.ip-duplicate': 'Dos equipos no pueden llevar la misma dirección.',
  'quiz.hint.gateway-wrong': 'La puerta de enlace tiene que ser la del router.',
  'quiz.hint.router-no-wan': 'El router también necesita su propia línea a Internet.',
  'quiz.hint.router-no-wan-address':
    'El cable WAN está puesto: ¿qué más necesita el router para salir?',

  // Domain validation failures.
  'internet-not-addable': 'El nodo Internet no se puede añadir.',
  'router-already-exists': 'Ya hay un router en el laboratorio.',
  'router-ip-in-dhcp-range': 'La dirección del router no puede estar dentro del rango DHCP ({start}-{end}).',
  'name-empty': 'El nombre no puede estar vacío.',
  'device-missing': 'Ese dispositivo ya no existe.',
  'name-taken': 'Ya hay un dispositivo llamado {name}.',
  'name-too-long': 'El nombre no puede superar los {max} caracteres.',
  'too-many-devices': 'Un laboratorio no puede tener más de {max} dispositivos.',
  'internet-not-deletable': 'El nodo Internet no se puede eliminar.',
  'self-connection': 'Un dispositivo no se puede conectar a sí mismo.',
  'phone-no-cable': 'Un móvil no admite cable: solo se conecta por WiFi.',
  'port-missing': 'Ese puerto no existe.',
  'port-occupied': 'Ese puerto ya está ocupado.',
  'wan-not-router': 'Ese puerto WAN no pertenece a un router.',
  'wan-only-internet': 'El puerto WAN solo se conecta a Internet.',
  'internet-only-wan': 'El nodo Internet solo se conecta al puerto WAN del router.',
  'cable-missing': 'Ese cable ya no existe.',
  'no-ethernet': 'Este dispositivo no tiene puerto Ethernet.',
  'no-wifi': 'Este dispositivo no tiene WiFi.',
  'no-wifi-network': 'No hay ninguna red WiFi disponible.',
  'no-router-yet': 'Todavía no hay ningún router en el laboratorio.',
  'invalid-ipv4': 'Escribe una dirección IPv4 válida, por ejemplo 192.168.1.1.',
  'router-ip-broadcast': 'La dirección del router no puede terminar en .0 ni en .255.',
  'dhcp-range-outside-subnet': 'El rango debe estar dentro de la subred {network}.',
  'dhcp-range-includes-router': 'El rango no puede incluir la dirección del router ({routerIp}).',
  'dhcp-range-inverted': 'La dirección final debe ser mayor o igual que la inicial.',
  'invalid-client-ipv4': 'Escribe una dirección IPv4 válida, por ejemplo 192.168.1.20.',
  'invalid-gateway': 'Escribe una puerta de enlace válida, por ejemplo 192.168.1.1.',
  'address-not-assignable': 'Este dispositivo no tiene dirección IP.',
  // D120: el cable entre dos habitaciones necesita una toma de pared en cada una. `room` llega
  // como el id de la habitación sin toma (o el centinela de «fuera de las habitaciones»), que la
  // interfaz cambia por su nombre del catálogo (`room.*`) antes de pintar la frase.
  'cable-no-socket':
    'No se puede pasar el cable de {from} a {to}: {room} no tiene toma de pared. Conéctalo por WiFi.',

  // Case import and export (S57). The six codes are pinned in Spanish on purpose.
  'formato-invalido': 'El enlace no contiene un caso válido. Comprueba que lo copiaste completo.',
  'version-no-soportada': 'Este caso se creó con otra versión de Net-Lab ({v}). Esta versión no puede abrirlo.',
  'esquema-invalido': 'Al caso le falta un dato o tiene un valor que Net-Lab no acepta: {campo}.',
  'demasiados-dispositivos': 'El caso tiene {n} dispositivos y el máximo es {max}.',
  'cable-invalido': 'Hay un cable que no se puede conectar: {detalle}',
  'payload-demasiado-grande': 'El enlace es demasiado largo para abrirlo ({n} caracteres, máximo {max}).',
};
