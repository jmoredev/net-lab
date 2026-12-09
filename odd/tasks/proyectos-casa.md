# Net-Lab — Proyectos: monta la red de una casa

Especificación v0.1, alineada con el código de `main` en `eed4f2c` (PR #23 mergeado). Rama `feat/proyectos-casa`.
Alcance: una categoría «Proyectos» dentro de Desafíos con el plano cenital de una casa, equipos fijos que solo se configuran, y tres equipos nuevos (Smart TV, consola, impresora).
Estado: el usuario aprobó S104–S109 (L1–L4). D83–D88 son decisiones del orquestador, tomadas con el mapa del código.

## Specs

**S104 — La idea.** «Se podría añadir simulaciones de montaje de una red de una casa? Se da un plano cenital completo de una casa (con sus muebles, ordenadores, todo) pero sin conectar nada a internet y se le pide al alumnado que conecte todos los dispositivos a la red (los que se pueden conectar) Indicando que los dispositivos no pueden moverse de su sitio, solo pueden configurarse.»

**S105 — Dónde.** «Desafíos, categoría «Proyectos» (Recomendado)». Descripción aceptada: «Reutiliza niveles, progreso y filtro. Un botón más en el filtro: Todos, Fácil, Medio, Difícil, Proyectos.»

**S106 — Paredes.** «Primero decorativo, paredes más adelante». Descripción aceptada: «Fase 1 sin paredes; las paredes como mejora posterior en otro PR.»

**S107 — Equipos nuevos.** Elegidos: «Smart TV» («Cable o WiFi.»), «Consola» («Cable o WiFi; buen ejemplo de «mejor por cable».») e «Impresora» («WiFi o cable; la comparte toda la casa.»). Los «Objetos no conectables» no se eligieron.

**S108 — El router.** «Router en el plano, fijo y sin cablear». Descripción aceptada: «Está donde llega la fibra; hay que conectarlo a Internet y desde ahí llegar a todo.»

**S109 — Las casas.** El usuario respondió «Sí, las tres (Recomendado)» a esta propuesta:

18 «El piso de estudiantes» (fácil). Router fijo en la entrada, donde llega la fibra. Smart TV en el salón, un portátil en cada uno de los dos dormitorios y un móvil en la cocina; todo dentro de la cobertura. Se resuelve conectando el router a Internet y conectando cada equipo por cable o WiFi. Qué se practica: el cable de la fibra al WAN, y elegir entre cable y WiFi.

19 «La casa familiar» (medio). Router en el salón, junto a la Smart TV y la consola. En el estudio, dos PCs de sobremesa (solo cable) y la impresora. En el dormitorio del fondo, un portátil y un móvil fuera de la cobertura. Se resuelve conectando el salón y el estudio, y añadiendo un repetidor para el dormitorio. Qué se practica: qué va por cable y qué por WiFi, y el repetidor en un plano real.

20 «La casa con oficina» (difícil). Cinco PCs de sobremesa (tres en la oficina y uno en cada dormitorio) para los 4 puertos del router, además de Smart TV, consola, impresora, portátil y dos móviles, uno de ellos en el jardín, fuera de la cobertura. Se resuelve añadiendo un switch y un repetidor. Qué se practica: que faltan puertos y el switch los multiplica, y planificar toda la red.

En las tres, los equipos del plano tienen candado; lo que añade el alumno (switch, repetidor, cables) sí se mueve. Gana cuando todos los equipos navegan.

## Decisiones

**D83 — Categoría.** `Level` gana un campo opcional `category?: 'project'`; sin él, el nivel es un desafío clásico, así que los 17 de antes no cambian. La dificultad sigue siendo `easy | medium | hard`: los proyectos también la tienen. El campo lo introduce T1, porque el candado depende de él; el filtro lo usa en T3.

**D84 — Equipos fijos.** En un nivel con `category: 'project'`, todos los equipos de su `startLab` están fijos, incluidos el nodo Internet y el router. Lo que añade el alumno no lo está. La lista se deriva en `App` del nivel activo (los ids son estables porque `enterLevel` clona el `startLab`) y llega al lienzo como prop. No es un campo del `Lab` ni del guardado, así que `labSchema`, `case.ts` y `storage` no cambian.
- Un equipo fijo no se arrastra (`pressDevice` no empieza el arrastre), pero sí se selecciona y se configura (S104: «solo pueden configurarse»). Tampoco se puede borrar.
- Lleva un candado pequeño junto al icono, con nombre accesible («Fijo» / "Fixed") y una línea en su panel que lo explica.
- Hoy no existe mover equipos con el teclado, así que no hay nada más que bloquear.
- Esto sustituye a D71 (`stays-put` en vez de fijar equipos) **solo en los proyectos**; los desafíos clásicos siguen con `stays-put`.

**D85 — El plano.** Es un dato solo de interfaz, `src/ui/floorPlans.ts`, indexado por `LevelId`: habitaciones (rectángulo y clave de nombre) y muebles (formas simples con un tipo: sofá, cama, mesa, escritorio, encimera, bañera, árbol…). Se dibuja justo después de `canvas__background` y antes de los cables, con `pointerEvents="none"` y `aria-hidden`. Es decorativo (S106): no afecta a la cobertura ni se guarda. Los nombres de las habitaciones son claves del catálogo («Entrada», «Salón», «Cocina», «Dormitorio», «Estudio», «Oficina», «Baño», «Jardín»). Fuera de un proyecto, el lienzo no tiene plano.

**D86 — Equipos nuevos.** Los tipos nuevos son `tv`, `console` y `printer`: un puerto `eth`, WiFi y dirección IP, y se comportan como clientes (`clientStatus`). Los nombres en español son «Smart TV», «Consola» e «Impresora», y en inglés, "Smart TV", "Console" y "Printer", con el patrón de nombres por defecto que ya existe. Entran en la paleta (también sirven en el modo libre), cada uno con su texto de ayuda, y se importan y exportan como un valor más del tipo. No llevan entrada nueva en las analogías.

**D87 — Las casas como niveles.** Los desafíos 18 `el-piso-de-estudiantes` (easy), 19 `la-casa-familiar` (medium) y 20 `la-casa-con-oficina` (hard) llevan `category: 'project'`.
- Al empezar: Internet y el router en su sitio, sin el cable WAN; el WiFi del router encendido; los clientes en automático, con su WiFi encendido pero sin unirse.
- Objetivos: un `online` por cada equipo conectable de la casa.
- Tests de resolubilidad: cada casa se resuelve con los controles. En el 19, el dormitorio del fondo no navega sin repetidor. En el 20, los cinco PC no navegan a la vez sin switch.
- Cada casa cabe en el lienzo de 1240×800, con 20 equipos como máximo contando el switch y el repetidor que añade el alumno.

**D88 — El filtro «Proyectos».** Es un quinto botón, después de «Difícil»: «Proyectos (3)» / "Projects (3)", con un color propio que no es de ninguna dificultad. «Fácil», «Medio» y «Difícil» siguen filtrando por dificultad sobre todos los niveles, proyectos incluidos. Las tarjetas de los proyectos llevan una etiqueta «Proyecto» además de la de dificultad.

## No objetivos

Que las paredes resten alcance a la WiFi (S106: otro PR, más adelante). Objetos no conectables. Presupuesto o informe del diseño. Varias plantas.

## Tasks

| ID | Specs | Ruta | Commit |
| --- | --- | --- | --- |
| T1 — Plano cenital decorativo por desafío y equipos fijos con candado | S104, S106, S108, D83–D85 | worker (worktree) | 2426245 |
| T2 — Equipos nuevos: Smart TV, consola e impresora | S107, D86 | worker (worktree) | e37456f |
| T3 — Las casas como desafíos y la categoría «Proyectos» en el filtro, README | S104, S105, S108, S109, D87, D88 | worker | 3c9c303 |

## Log

**L1 — Petición (usuario, verbatim).** «Se podría añadir simulaciones de montaje de una red de una casa? Se da un plano cenital completo de una casa (con sus muebles, ordenadores, todo) pero sin conectar nada a internet y se le pide al alumnado que conecte todos los dispositivos a la red (los que se pueden conectar) Indicando que los dispositivos no pueden moverse de su sitio, solo pueden configurarse. No sé si sería como un desafío o como otro modo aparte, analiza mi idea y me dices»

**L2 — Cuestionario (usuario).** Dónde: «Desafíos, categoría «Proyectos» (Recomendado)». Paredes: «Primero decorativo, paredes más adelante». Equipos nuevos: «Smart TV», «Consola», «Impresora». Router: «Router en el plano, fijo y sin cablear».

**L3 — Autorización (usuario, verbatim).** «adelante», a esta propuesta: crear el documento de la feature, proponer las casas concretas antes de programar y empezar por la entrega 1 (plano y equipos fijos) en una rama nueva.

**L4 — Las casas (usuario).** «Sí, las tres (Recomendado)» a la propuesta de S109.

**L5 — T1 y T2 hechas.** Dos workers en paralelo, cada uno en su worktree, integrados con cherry-pick: T2 `e37456f` (tipos `tv`, `console` y `printer`; dos fixtures usaban `printer` como tipo desconocido y ahora usan `toaster`) y T1 `2426245` (`category`, `lockedDeviceIds`, candado, nota en el panel, sin borrar ni arrastrar un fijo, `FloorPlanLayer` y `floorPlanOf` todavía vacío). Integrado: 886 tests, `tsc` limpio. Pendiente para T3: llenar `floorPlanOf` y relajar el test que lo fija a `undefined`.

**L6 — T3 hecha (3c9c303).** Casas 18–20 con su plano, filtro «Proyectos (3)» con color propio, etiqueta «Proyecto» en las tarjetas y README. 917 tests, `tsc` limpio, build OK. Posiciones con sus distancias en el comentario de `AT` de `levels.ts`:
- 19: dormitorio del fondo a 592 y 505 del router, repetidor en (460,440).
- 20: móvil del jardín a 784 y cinco PC para 4 puertos.

Hay dos desviaciones, decididas por el worker:
- El nombre accesible del grupo del filtro pasa de «Filtrar por dificultad» a «Filtrar los desafíos», porque el quinto botón filtra una categoría y no una dificultad.
- La regla de cobertura de `curriculum.test.ts` se aplica ahora por equipo (`OUT_OF_COVERAGE_DEVICES`) y no por nivel.

Una nota: en el 19, el portátil del fondo también puede ir por cable. El repetidor sigue siendo necesario por el móvil.

**L7 — Revisión nativa de la rama (`review-3c813b49a4cb040c`, legibilidad y fiabilidad).**
- R3-001 (crítico) tumbó la desviación de L6: el nombre del grupo del filtro había cambiado sin que nadie lo pidiera. La corrección `2332864` devuelve «Filtrar por dificultad» / "Filter by difficulty", con un plan de 4 líneas.
- El validador la aceptó y la revisión quedó **aprobada y reconocida**.
- Aviso que no bloquea, R2-001: un comentario de `houseLevels.test.ts` decía «seven» por «seventeen». Se arregló después de la revisión.

**L8 — Visto bueno (usuario, verbatim).** Probado en local: «Perfecto, me gusta mucho, ahora hay que iterar sobre esto para mejorar los proyectos». Entrega: «PR ahora y mejoras en otra rama (Recomendado)». Las mejoras elegidas para la rama siguiente son «Objetivos de buen diseño», «Valoración con estrellas», «Paredes que restan alcance» y «Más proyectos».
