# Net-Lab — Misiones del docente: casos con objetivos

Especificación v1.0, rama `feat/misiones-docente`, desde `main` en `1bd44fa`.
Alcance: el docente exporta un caso con objetivos que la app comprueba sola, como en los niveles, además de objetivos de buen diseño con estrellas, equipos fijos y límite de material. El alumno ve su progreso y un aviso al terminar. Es la pieza que `odd/tasks/desafios.md` dejaba para el futuro: «el formato de caso ya viaja; falta la pieza «objetivo»».
Estado: el usuario aprobó S136–S141 (L1–L3). D128–D138 son decisiones del orquestador.

## Specs

**S136 — La petición.** El usuario pregunta: «Las misiones del docente no se pueden hacer ya? No puedo yo diseñar un laboratorio y compartirlo luego?». Se le explica que los casos ya viajan, pero sin objetivos que se comprueben solos. Responde: «Vale, hacemos esa parte de los objetivos».

**S137 — Cómo se definen los objetivos.** «Los añade al exportar (Recomendado)». Descripción aceptada: «En el diálogo de exportar aparece «Objetivos»: eliges el tipo y el equipo («Portátil-1 → navega por cable») y los vas añadiendo a una lista.» Vista previa aceptada:

```
Exportar caso
Título:   Red del aula 2.ºB
Consigna: Conecta todos los equipos

Objetivos
 [Llega a Internet ▾] [Portátil-1 ▾] [+ Añadir]
 • Portátil-1 llega a Internet      ✕
 • Impresora-1 navega con IP manual  ✕
```

**S138 — Los tipos de objetivo.** «Los 5 más comunes (Recomendado)». Descripción aceptada: «Llega a Internet, navega por cable, navega por WiFi en una banda, tiene IP manual y tiene un nombre concreto. Cubren casi todos los niveles.»

**S139 — Los extras.** Elegidos los tres:
- «Equipos fijos con candado»: «Los equipos que pone el docente no se pueden mover ni borrar, como en los proyectos.»
- «Objetivos de buen diseño y estrellas»: «Objetivos opcionales que dan de 1 a 3 estrellas.»
- «Límite de material»: «Como máximo N switches y N repetidores.»

**S140 — Al terminar.** «Aviso en pantalla (Recomendado)». Descripción aceptada: «¡Misión cumplida!» en el panel, como al superar un nivel. El docente lo ve en la pantalla del alumno.»

**S141 — Lo que ya existe no cambia.** Un caso sin objetivos se exporta, se abre y se ve exactamente igual que hoy, y los niveles no cambian.

**S142 — Avisar de los objetivos imposibles.** El usuario: «Merge hecho, haz la pendiente 1, de la mejora posible». La mejora (L5): «Que el diálogo avise si un objetivo es imposible por las tomas de pared, como un cable para un equipo en una habitación sin toma.»

## Decisiones

**D128 — La misión viaja en el caso, como un bloque opcional.**
- En el dominio, `CaseData` gana `mission: Mission | null`, con `Mission = { goals: Goal[]; designGoals: Goal[]; materialLimit?: MaterialLimit; lockedIds: string[] }`. Los `Goal` son los de `levels.ts`, restringidos a los cinco tipos de S138: `online`, `wired-online`, `band-is`, `manual-online` y `device-named`.
- En el payload hay un bloque nuevo, opcional y al nivel superior: `mision?: { objetivos: Objetivo[]; diseno?: Objetivo[]; material?: { switch: number; repetidor: number }; fijos?: number[] }`.
  - Cada objetivo referencia el equipo por su **índice en `dispositivos`**, como hacen `cables` y `tomas`.
  - Forma de un objetivo, con `k` para el tipo y `d` para el índice: `{ k: 'online', d }`, `{ k: 'wired-online', d }`, `{ k: 'manual-online', d }`, `{ k: 'band-is', d, banda: '2.4' | '5' }` y `{ k: 'device-named', d, n }`.
- El bloque solo se escribe si hay misión. `encodeCase` lo vuelve a leer para validarlo, igual que el resto del payload.
- `decodeCase` lo valida y devuelve los ids de los equipos (`d1…dN`) a partir de los índices:
  - índices dentro de rango, y que el equipo admita ese objetivo (D131);
  - como máximo `MAX_MISSION_GOALS` objetivos (12) y `MAX_MISSION_DESIGN_GOALS` de diseño (6);
  - nombres con `MAX_NAME_LENGTH` como máximo;
  - límites de material enteros entre 0 y 20;
  - `fijos` sin duplicados.
  - Un error da `esquema-invalido`, con una ruta del payload (`mision.objetivos[2].d`).
- La versión del caso sigue siendo 1: una versión anterior de la app ignora el bloque y abre el caso como uno normal.

**D129 — La misión se evalúa con lo que ya existe.**
- Los objetivos se comprueban con `evaluateGoals`/`isGoalMet`.
- Las estrellas salen de una función que generaliza `starsOf` a un conjunto de objetivos de diseño con su límite de material, sin depender de `isProjectLevel`. Los niveles siguen dando exactamente las mismas estrellas.
- Los equipos fijos son `mission.lockedIds`.

**D130 — Se conserva al recargar.** La envoltura de `caseStorage` (`net-lab:caso:v1`) gana un campo opcional `mision`, con el mismo vocabulario del payload, así que al recargar se recupera la misión junto con el caso. Un caso guardado sin misión se lee y se escribe igual que hoy, byte a byte.

**D131 — Qué equipos admite cada objetivo.**
- Nunca entran el nodo Internet, el router, los switches ni los repetidores.
- `online`: cualquier equipo cliente.
- `wired-online`: un cliente con puerto Ethernet.
- `band-is`: un cliente con WiFi.
- `manual-online`: un cliente con dirección IP.
- `device-named`: cualquier equipo menos el nodo Internet. Lleva el nombre que tiene que tener, de 1 a `MAX_NAME_LENGTH` caracteres.

Las mismas reglas se usan en el diálogo, para ofrecer solo equipos válidos, y en el codec.

**D132 — El alumno (S140).** Con un caso con misión abierto, encima del lienzo se ve un panel de misión con:
- el título, la consigna y el autor del caso;
- la lista de objetivos con sus frases (`levels.goal*`, las mismas que usan los niveles) y el progreso «2/4 objetivos»;
- los objetivos de buen diseño con las estrellas y la línea de material;
- el aviso «¡Misión cumplida!» cuando se cumplen todos los objetivos. Con estrellas, lo dice con sus estrellas, igual que los proyectos.

Además:
- Los equipos de `lockedIds` llevan candado, como en los proyectos.
- El límite de material se aplica igual que en los proyectos.
- Se reutiliza `GoalsPanel` o sus piezas, sin cambiar lo que ven los niveles. Si hace falta, `GoalsPanel` pasa a recibir un conjunto de objetivos en lugar de un `Level`, sin cambiar su DOM en los niveles.
- No se guarda la «mejor marca»: las estrellas son las actuales.
- Entrar en un nivel cierra el caso y su misión, y abrir un caso cierra el nivel, como hoy.

**D133 — El docente (S137–S139).** El diálogo de exportar gana tres secciones nuevas, debajo de título, consigna y autor:
- **Objetivos:** un desplegable de tipo, un desplegable de equipo (solo los válidos, D131), el dato extra que pida el tipo (banda o nombre) y «Añadir». La lista se ve con las mismas frases que verá el alumno, y cada objetivo tiene su botón «Quitar».
- **Buen diseño (opcional):** el mismo constructor.
- **Equipos fijos:** una casilla por equipo.
- **Material (opcional):** dos números, switches y repetidores. Vacíos, no hay límite.

Más reglas:
- Sin objetivos, el caso no lleva bloque `mision`.
- Los extras solo se exportan si hay al menos un objetivo.
- Al volver a exportar una misión abierta, el diálogo viene relleno con ella.
- Sin objetivos, el diálogo funciona exactamente como hoy (S141).

**D134 — Textos.** Las frases de los objetivos son las de los niveles. Hay textos nuevos, en español de España y en inglés, para:
- las secciones del diálogo, los tipos y «Añadir»/«Quitar»;
- «¡Misión cumplida!».

**D135 — Riesgo.**
- T1 cambia el formato del caso y de su guardado (ítem 1, compatible al añadir).
- T2 toca `GoalsPanel`, que comparten todos los niveles (ítem 3).
- T1 y T2 van con revisión nativa escalada. El verificador independiente no arranca en este entorno, porque pide la política de subagentes en segundo plano, que es del usuario.

**D136 — Ruta.**
- T1 (el dominio) primero.
- Después T2 (el alumno) y T3 (el docente), uno detrás del otro, porque comparten `App.tsx` y los textos.
- T4: el navegador y el README.

**D137 — El aviso de un objetivo imposible (S142).** Una función pura de dominio comprueba si cada objetivo se puede cumplir según la regla de las tomas (D120 y S132 de `odd/tasks/paso-de-cables.md`). Responde `ok`, `needs-move` o `impossible`, junto con la habitación que falla:
- Un laboratorio sin habitaciones siempre da `ok`.
- `device-named` siempre da `ok`, porque no necesita Internet.
- Para llegar a Internet (`online`, `wired-online`, `band-is`, `manual-online`), la habitación del router tiene que tener toma.
- `wired-online`, y `online` o `manual-online` en un equipo sin WiFi, necesitan además el cable del equipo al router: o los dos están en el mismo espacio, o los dos espacios tienen toma.
- Si algo falla y todos los equipos implicados están fijos, es `impossible`. Si alguno no está fijo, es `needs-move`, porque el alumno podría moverlo. Quién está implicado depende de lo que falla: en la toma de la fibra, solo el router, porque mover el equipo del objetivo no le da toma a la habitación del router (R3-001, L7); en el cable, el equipo del objetivo y el router.
- No se comprueba la cobertura WiFi: con repetidores casi siempre tiene arreglo.

En el diálogo:
- Cada objetivo de la lista (también los de buen diseño) muestra su aviso, sin bloquear la exportación:
  - `impossible`: «No se puede cumplir: {room} no tiene toma de pared.»
  - `needs-move`: «Solo se puede cumplir si el alumno mueve un equipo: {room} no tiene toma de pared.»
- El aviso se recalcula al marcar o desmarcar los equipos fijos.
- El nombre de la habitación sale de `roomName`. Fuera de las habitaciones es «el exterior», y si no se conoce el nivel, «esa habitación».

## Tasks

| ID | Specs | Ruta | Commit |
| --- | --- | --- | --- |
| T1 — Dominio: `Mission`, el bloque `mision` del caso (leer, escribir, validar, rutas de error), las reglas de D131 y las estrellas generalizadas | S136, S138, S139, S141, D128, D129, D131 | worker + revisión escalada | 40b2217, 8083e85 |
| T2 — Alumno: `caseStorage` con misión, estado de misión en `App`, panel de misión con progreso, diseño, estrellas, material, aviso y candados | S139–S141, D130, D132, D134 | worker + revisión escalada | 762a378, 8083e85 |
| T3 — Docente: constructor de objetivos en el diálogo de exportar, extras y reexportar con la misión cargada | S137–S139, S141, D133, D134 | worker | 14ca2b3 |
| T4 — Navegador (el docente exporta, el alumno abre y la cumple) y README | S136–S141 | inline | inline (browse) |
| T5 — S142: aviso de objetivos imposibles o que obligan a mover un equipo, en el diálogo de compartir | S142, D137 | worker | cc40da5 |
| T6 — Avisos de la revisión de rama (L7): R3-001, la rama de la fibra juzga solo si el router está fijo; R2-003, el comentario de `GoalFeasibility` dice que `ok` es «la regla de las tomas no tiene objeción» | S142, D137 | worker | (commit T6) |

## Log

**L1 — Petición original del usuario.** «Las misiones del docente no se pueden hacer ya? No puedo yo diseñar un laboratorio y compartirlo luego?» Tras la explicación: «Vale, hacemos esa parte de los objetivos».

**L2 — Respuestas a las preguntas de diseño.**
- Cómo se definen: «Los añade al exportar (Recomendado)».
- Tipos: «Los 5 más comunes (Recomendado)».
- Extras: «Equipos fijos con candado, Objetivos de buen diseño y estrellas, Límite de material».
- Al terminar: «Aviso en pantalla (Recomendado)».

**L3 — Mapa del explorador.**
- Codec (`case.ts`):
  - El payload es `{ v, caso?, lab }`.
  - Los campos desconocidos se ignoran, así que un bloque nuevo es compatible hacia delante.
  - `encodeCase` vuelve a leer lo que escribe, y por eso el bloque nuevo tiene que leerse.
  - Al importar, los ids de los equipos se reconstruyen por posición (`d<i+1>`).
- La envoltura de `caseStorage` solo guarda `caso`.
- `GoalsPanel` recibe un `Level` (con `LevelId`, textos por nivel y plano).
- `levelProgress` descarta los ids que no son de nivel.
- El diálogo de exportar (`ExportDialog.tsx`) ya recibe `lab`, así que tiene la lista de equipos.
- Los únicos `<select>` que hay hoy están en `DevicePanel`.
- Tests que tocan esto: `case.test.ts` (payload 294, límites 646, cobertura de campos 826), `exportDialog.test.tsx`, `importDialog.test.tsx`, `case.test.tsx` y `appLevels.test.tsx`.

**L4 — T1 y T2 hechas (`40b2217`, `762a378` y `8083e85`).**
- **T1.**
  - `src/domain/mission.ts` (`Mission`, `goalAcceptsDevice`, `eligibleDevicesFor`, `missionIsComplete`, `missionStars`).
  - El bloque `mision` en `case.ts`: los equipos van por índice, las rutas de error son `mision.*` y una misión vacía se rechaza, así que quien llama pasa `null`.
  - `starsFor`, que también usa `starsOf`. Diferencial contra `f236a76`: los 22 casos de hoy salen idénticos byte a byte y las estrellas de los niveles no cambian.
  - `device-named` admite también el router, el switch y el repetidor, porque el reto 10 renombra el router.
- **T2.**
  - `caseStorage` guarda la misión con los **ids** de los equipos (no por índice, porque el orden cambia si el alumno borra un equipo) y `equipos`, los ids que trae el caso, para contar el material.
  - `MissionPanel` reutiliza `goalSentence`, `materialSentence` y `GoalLine` de `GoalsPanel`, que no cambia: hay un diferencial HTML de 5 niveles y un test con las huellas de la base.
  - El límite de material solo cuesta la tercera estrella, como en los proyectos.
- **Revisión nativa escalada.**
  - La primera (`review-0422dba6052137ba`) se atascó: el STATUS nativo superó su tiempo dos veces y, al hacer commit de T2, cambió el alcance.
  - Con la autorización del usuario (actor `jmoredev`), se recuperó como `review-85054484da170611` sobre T1 y T2 juntos.
  - Pidió una corrección, R3-001 (CRITICAL): una misión guardada se perdía si el alumno borraba un equipo de un objetivo. Se corrigió en `8083e85` (85 líneas, con el test en RED primero): ahora el objetivo se conserva como no cumplido y se quita solo el candado del equipo que ya no está.
  - El validador dirigido la aceptó y la revisión quedó **aprobada y reconocida**.
- Aviso que no bloquea, para T3: R3-002, una misión con límite de material pero sin objetivos de diseño no muestra sus estrellas.
- 1370 tests.

**L5 — T3 (`14ca2b3`) y T4.**
- T3:
  - `MissionBuilder.tsx` es el constructor compartido de objetivos y de buen diseño. El diálogo tiene además las secciones de equipos fijos y material.
  - Con cero objetivos, los extras se ven desactivados con una nota y el caso sale igual que hoy, byte a byte.
  - Al volver a exportar, el diálogo viene relleno. Los objetivos de equipos que ya no están se quitan, con una nota.
  - Corregido R3-002: hay estrellas también cuando solo hay límite de material.
  - README: sección «Misiones».
  - 1389 tests.
- T4 se comprobó en el navegador con `browse` (Brave del usuario):
  - El docente rellenó dos objetivos, uno de diseño, el router fijo y el material (0 switches, 1 repetidor). El enlace se decodificó y trae `mision` = `{objetivos: [online d1, wired-online d3], diseno: [wired-online d1], material: {switch: 0, repetidor: 1}, fijos: [0]}`.
  - El alumno abrió el enlace en otra pestaña, aceptó el `confirm` y vio el panel con «0/2 objetivos». Al conectar la fibra pasó a «1/2» y el objetivo de diseño se cumplió. El router lleva candado.
  - Se revisó la captura de pantalla.
  - Funcionó también la regla de duplicados («Ese objetivo ya está en la lista.»).
- Hallazgo: el constructor deja poner objetivos imposibles según las tomas de pared. En el laboratorio de la prueba (la casa 18 en modo libre), «Portátil-1 navega por cable» no se puede cumplir, porque su dormitorio no tiene toma. Queda como posible mejora.
- La evaluación de RDD (`8083e85..`) no pide revisión.

**L6 — PR #34 mergeado. El usuario: «Merge hecho, haz la pendiente 1, de la mejora posible».** Nueva rama `feat/misiones-avisos` desde `main` (`1953d36`), con S142, D137 y T5.

**L7 — T5 (`cc40da5`).**
- `goalFeasibility(goal, lab, lockedIds)` en `mission.ts` reutiliza `missingSocketBetween`, también para la fibra de S132, y no comprueba la cobertura WiFi.
- `MissionBuilder` muestra el aviso con `role="note"` y `aria-describedby`, con el nombre de la habitación por `roomName`. Lo recalcula al cambiar los equipos fijos y nunca bloquea la exportación.
- 1407 tests y `tsc` limpio.
- Comprobado en el navegador con `browse`, en la casa 18 abierta como nivel, con el objetivo «Portátil-1 navega por cable»:
  - Con solo el Router fijo: «Solo se puede cumplir si el alumno mueve un equipo: Dormitorio no tiene toma de pared.»
  - Con el Router y Portátil-1 fijos: «No se puede cumplir: Dormitorio no tiene toma de pared.»
  - «Smart TV-1 llega a Internet» no muestra aviso.
  - Se revisó la captura.

**L7 — Revisión nativa de la rama `feat/entregas` (lineage `review-76087cc3bfbce1c0`, aprobada con avisos informativos).** El usuario: «Arreglamos  todo antes de subir nada». Avisos de esta feature: R3-001 (`src/domain/mission.ts:204`): «The fibre check passes both the goal device and the router to `verdict`, so when the router is fixed in a room without a socket but the goal device is free, the warning says `needs-move` even though moving the goal device cannot add the router's missing socket; the goal is actually impossible. The fibre branch should judge only the router's locked state.» R2-003 (`src/domain/mission.ts:148`): «The `GoalFeasibility` comment defines `ok` as «a goal the lab can satisfy», but `goalFeasibility` returns `ok` for unjudgeable cases: no rooms, no router or Internet node, or a goal device missing from the lab. The status really means «the wall-socket rule has no objection», not «satisfiable».»
