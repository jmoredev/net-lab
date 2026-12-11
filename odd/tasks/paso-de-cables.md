# Net-Lab — Paso de cables por tomas de pared

Especificación v1.0, rama `feat/paso-de-cables`, desde `main` en `5934384`.
Alcance: en los proyectos, un cable entre equipos de habitaciones distintas solo se puede tender si las dos habitaciones tienen una toma de pared. En ese caso, el cable entra por una toma y sale por la otra, y el tramo oculto se dibuja discontinuo y translúcido. Si no hay tomas, se rechaza el cable y el alumno tiene que conectarse por WiFi.
Estado: el usuario aprobó S127–S131 (L1–L2). D117–D126 son decisiones del orquestador.

## Specs

**S127 — La petición.** Literal del usuario:
- «Un equipo con entrada/salida de ethernet no se puede conectar con otro que se encuentra en otra habitación si en lla pared no hay una entrada/salida de cable para poder pasar el cable a la otra habitación (como pasa en la realidad que se pasan los cables por las canaletas internas de las paredes)»
- «Si un equipo no se puede conectar a otro por cable entonces se fuerza a que el alumno lo deba de conectar por wifi.»

**S128 — El recorrido del cable.** Literal del usuario:
- «Al conectar un equipo con otro, si hay canaleta disponible, el cable va a la canaleta de lla habitaciópn y sale por la otra canaleta hasta el equipo que conecta»
- «La parte del cable que se queda "oculta" (que va por la pared,techo o suelo, es indiferente) se pintará con línea discontía y con transparencia»

**S129 — Cómo se conectan las tomas.** «Todas con todas (Recomendado)». Descripción aceptada: «Si dos habitaciones tienen toma, se puede pasar un cable entre ellas. Es como el cableado de una casa real que llega a un cuadro común, y lo más fácil de entender.» Vista previa aceptada:

```
Salón [toma] ─ ─ ─ ┐
                 ├─ ─ [toma] Estudio
Oficina [toma] ─ ┘
Dormitorio (sin toma) → solo WiFi
```

**S130 — Quién pone las tomas y cuántos cables caben.**
- Quién las pone: «Vienen puestas en cada casa (Recomendado)». Descripción aceptada: «Las coloco yo al diseñar cada proyecto. El alumno las ve y decide: cable si hay toma y, si no, WiFi.»
- Capacidad: «Sin límite (Recomendado)». Descripción aceptada: «Por una toma pasan todos los cables que hagan falta. La regla se entiende sola: sin toma no hay cable.»

**S131 — Las casas que ya existen.** «Tomas donde hacen falta, y alguna sin toma (Recomendado)». Descripción aceptada: «Pongo tomas para que sus soluciones por cable sigan funcionando, y dejo sin toma alguna habitación con equipos de cable, para que la regla se note.»

**S132 — El cable de la fibra también pasa por la canaleta.** Literal del usuario: «Pero algo no se está haciendo, si yo conecto dos elementos, el cable va recto entre ellos, no sentra por la canaleta correspondiente y sale por la otra parte». Pasó en «el primer royecto de todos de los desafios» (la casa 18) al conectar «El router con Internet».

**S133 — Las tomas, bien visibles.** Literal del usuario: «Por otro lado las tomas de pared hay que destacarlas de alguna forma para que se vean claramente que existen, me han costado encontrarlas». Opción elegida: «Placa más grande y de color (Recomendado)». Descripción aceptada: «Un enchufe de red bien visible, de color naranja, con borde y el icono de la conexión.»

**S134 — El cable se ve hasta soltarlo.** Literal del usuario: «He conectado televisor con el router y funciona, lo que no me gusta es sin terminar de soltar el cable en el router ya se pasa por la canaleta, haciendo que se pierda la visión del cable. Hasta que no se suelte el cable en la otra conexión que no se pase por la canaleta para tener el cable visible»

**S135 — Las casas guardadas antes de las tomas.** Al cargar un laboratorio guardado de una casa que no trae habitaciones ni tomas, recibe las de su casa. Si trae cables que ya no se permiten, la respuesta elegida es «Quitarlos y avisar (Recomendado)». Descripción aceptada: «Se quitan solo esos cables y aparece un aviso: «Se han quitado 2 cables que no pueden pasar entre habitaciones sin toma». Lo demás se conserva.»

## Decisiones

**D117 — Las habitaciones y las tomas viajan con el laboratorio.** Se sigue el patrón de las paredes (D101):
- `Lab` gana dos campos **opcionales**:
  - `rooms?: Room[]`, con `Room = { id, rect }` en unidades del lienzo.
  - `sockets?: WallSocket[]`, con `WallSocket = { id, roomId, x, y }`. El punto está sobre una pared de su habitación.
- Solo los tienen los proyectos (casas 18–22). Los desafíos clásicos 1–17 y el laboratorio libre no los tienen, así que la regla no se aplica y todo queda exactamente igual.
- Los ids de habitaciones y tomas son de los datos del nivel y no usan `lab.seq`.
- El dominio no importa `src/ui/floorPlans.ts`. Un test comprueba que las habitaciones de cada casa (id y rectángulo) coinciden con las del plano.

**D118 — Formato guardado, compatible.**
- `labSchema` lee y valida `rooms` y `sockets` antes de los enlaces, con límites (`MAX_ROOMS`, `MAX_SOCKETS`), coordenadas finitas dentro del lienzo, ids únicos y un `roomId` existente.
- Un laboratorio sin esos campos se lee y se vuelve a escribir byte a byte igual. Un campo inválido no carga nada, como con las paredes.
- Lo mismo en los casos (`case.ts`, con campos opcionales del payload y rutas de error) y en `labComparison.ts` (orden canónico).
- Deshacer y rehacer los conservan sin hacer nada, porque guardan el `Lab` entero.

**D119 — La habitación de un punto.** Hay una función de dominio que devuelve la habitación que contiene un punto: para un equipo, el centro de su caja.
- El nodo Internet está fuera de la casa. Desde L7, el cable de la fibra (router ↔ Internet) también pasa por una toma: la habitación del equipo que se conecta a Internet necesita una toma; si no la tiene, se rechaza con `cable-no-socket` y {room} es esa habitación. En un laboratorio sin habitaciones nada cambia.
- Fuera de todas las habitaciones cuenta como un espacio más sin toma.

**D120 — La regla (S127, S129, S130).** `connectCable` rechaza un cable entre dos equipos de habitaciones distintas si alguna de las dos no tiene toma.
- Código de validación nuevo, `cable-no-socket`. Texto en español de España: «No se puede pasar el cable de {from} a {to}: {room} no tiene toma de pared. Conéctalo por WiFi.», con la frase equivalente en inglés.
- Se ve igual que los demás rechazos: en el aviso del lienzo y en el bloque de conexiones del panel.
- El orden de los rechazos de antes no cambia; el nuevo va al final.
- Las tomas no tienen límite de cables.

**D121 — Mover un equipo cableado.** `moveDevice` rechaza, con el mismo código, mover un equipo a otra habitación si alguno de sus cables se queda sin camino. Así nunca existe un cable imposible.

**D122 — El recorrido (S128).** Una función de dominio da los puntos del cable:
- Misma habitación, o sin habitaciones: puerto → puerto, como hoy.
- Habitaciones distintas: puerto A → toma de A → toma de B → puerto B. En cada habitación se usa la toma más cercana al equipo, y el desempate es determinista.
- El tramo de toma a toma es el oculto.
- Cable a Internet en un laboratorio con habitaciones (L7): puerto del equipo → su toma → Internet. El tramo de la toma a Internet es el oculto: va por la pared y sale de la casa.

**D123 — Cómo se dibuja (S128).**
- Las tomas se dibujan como una placa bien visible sobre la pared (L7, S133): más grande y de color naranja, con borde y el icono de un conector de red.
- Los tramos visibles del cable siguen siendo líneas sólidas. El tramo oculto es discontinuo y translúcido (`stroke-dasharray` y `opacity` en CSS).
- La zona de clic, la selección, el botón de borrar (en el punto medio del recorrido) y la animación del paquete (S23) siguen el recorrido completo.
- La vista previa al arrastrar es una línea recta y visible, del puerto al puntero, hasta que se suelta el cable; solo el cable ya soltado pasa por las tomas (L8, S134).

**D124 — Las casas (S131).** En cada casa hay tomas donde su solución actual por cable cruza de habitación:
- 18: el salón y el recibidor (la TV por cable).
- 19: el salón y el estudio.
- 20: el recibidor del switch, el salón y las habitaciones de los ordenadores.

Al menos una habitación con un equipo que podría ir por cable (una TV, consola o portátil) se queda sin toma, y ese equipo solo puede conectarse por WiFi. Ninguna habitación sin toma guarda un equipo que solo vaya por cable (un ordenador) y que haga falta para superar el nivel. Cada casa sigue siendo resoluble, con sus 3 estrellas, y un test demuestra que en ella el cable sin toma se rechaza.

**D125 — Riesgo.** Hay dos cambios de alto riesgo:
- El formato guardado (ítem 1).
- `connectCable` y `moveDevice`, que comparten todos los niveles (ítem 3).

T1 se hace en un commit propio, con verificador independiente y revisión nativa escalada.

**D126 — Ruta.**
- T1, el dominio, primero, con un worker.
- Después, T2 (la interfaz) y T3 (las casas) en paralelo, cada una con un worker en su worktree dentro de `.worktrees/` (no dentro de `.git`, para que carguen los tests de jsdom). Las dos tocan ficheros distintos; el README solo lo toca T3.
- T4, la comprobación en el navegador, con el verificador.

**D127 — La actualización de un guardado antiguo (S135).**
- Al cargar el laboratorio guardado en el navegador, una función pura de dominio reconoce la casa cuando el laboratorio no tiene `rooms` ni `sockets` y sus paredes coinciden, en orden canónico, con las de una casa (18–22).
- Si la reconoce, le pone las habitaciones y las tomas de esa casa y quita solo los cables que la regla rechaza, incluida la fibra.
- Lo demás se conserva: equipos, posiciones, IP, nombres y el resto de los cables.
- Se avisa una vez con un mensaje nuevo, en español de España: «Se han quitado {count} cables que no pueden pasar entre habitaciones sin toma.», y en singular cuando es 1: «Se ha quitado 1 cable que no puede pasar entre habitaciones sin toma.». Va con su equivalente en inglés y se muestra en el aviso del lienzo. Si no se quita ningún cable, no hay aviso.
- El laboratorio actualizado se vuelve a guardar.
- Los laboratorios que no son de una casa, y los que ya tienen habitaciones, no cambian.
- Riesgo: ítem 1, porque reescribe datos guardados y puede quitar cables. Lleva verificador independiente y una evaluación escalada.

## Tasks

| ID | Specs | Ruta | Commit |
| --- | --- | --- | --- |
| T1 — Dominio: `rooms` y `sockets`, validación, guardado, casos y comparación; habitación de un punto; regla en `connectCable` y `moveDevice`; recorrido del cable; mensajes es/en | S127–S130, D117–D122, D125 | worker + verificador + revisión | d1d5297, 340f2cc |
| T2 — Interfaz: tomas en el lienzo, cable en polilínea con el tramo oculto discontinuo y translúcido, clic y borrado, vista previa, animación del paquete y rechazo en el panel | S128, D122, D123 | worker (worktree) | 9606100, 9d95df1 |
| T3 — Casas 18–22: habitaciones y tomas, test de coincidencia con el plano, soluciones y estrellas, una habitación sin toma por casa, README | S129–S131, D117, D124 | worker (worktree) | 5d4cab5 (merge cae425f) |
| T4 — Comprobación en el navegador | S127–S131 | inline (el verificador no arrancó, L6) | — |
| T5 — L7: la fibra pasa por la toma de la habitación del router; tomas naranjas, más grandes y con icono; README | S132, S133, D119, D122, D123 | worker | 69df928 |
| T6 — L8: la vista previa sigue recta y visible hasta soltar el cable | S134, D123 | inline | ac8946c |
| T7 — S135: casas guardadas antes de las tomas, con sus tomas y sin los cables imposibles, más un aviso | S135, D127 | worker + revisión escalada (el verificador no arrancó) | 8fbbedd, 6e3e3af |

## Log

**L1 — Petición original del usuario.** «PR mergeada, ahora quiero añadir una nueva funcionalidad grande y es el paso de cables. Un equipo con entrada/salida de ethernet no se puede conectar con otro que se encuentra en otra habitación si en lla pared no hay una entrada/salida de cable para poder pasar el cable a la otra habitación (como pasa en la realidad que se pasan los cables por las canaletas internas de las paredes) Si un equipo no se puede conectar a otro por cable entonces se fuerza a que el alumno lo deba de conectar por wifi.
Al conectar un equipo con otro, si hay canaleta disponible, el cable va a la canaleta de lla habitaciópn y sale por la otra canaleta hasta el equipo que conecta
La parte del cable que se queda "oculta" (que va por la pared,techo o suelo, es indiferente) se pintará con línea discontía y con transparencia»

**L2 — Respuestas a las preguntas de diseño.** Las cuatro fueron la opción recomendada: «Todas con todas (Recomendado)», «Vienen puestas en cada casa (Recomendado)», «Sin límite (Recomendado)» y «Tomas donde hacen falta, y alguna sin toma (Recomendado)».

**L3 — Mapa del explorador.**
- Hoy las habitaciones solo existen en la interfaz (`floorPlans.ts`).
- `wallsBetween` no sirve para saber si dos equipos están en habitaciones distintas, porque un cable puede pasar por el hueco de una puerta: en la casa 18, la TV y el router cruzan 0 paredes y están en habitaciones distintas. Hace falta saber qué habitación contiene cada punto.
- `connectCable` está en `lab.ts:179` y el reductor tiene `connect-cable`.
- Los cables se dibujan en `LabCanvas.tsx` 627–686 (`cableEnds` en 1256) y la animación usa `routeSegments` (`animation.ts:50`).
- Para guardar se sigue el patrón de las paredes (`labSchema`, `case.ts`, `labComparison.ts`).
- Hay soluciones por cable que cruzan de habitación en las casas 18 (la TV, como objetivo de diseño), 19 (PC-1 y PC-2 al router) y 20 (el switch y los cinco ordenadores). Las casas 21 y 22 cablean dentro del salón.

**L4 — T1, el dominio (`d1d5297` y `340f2cc`).**
- Lo que añade:
  - `Lab.rooms?` y `Lab.sockets?`, con `MAX_ROOMS` 32, `MAX_SOCKETS` 64 y `SOCKET_WALL_TOLERANCE` 12.
  - `src/domain/rooms.ts`: `roomOf`, `deviceRoom`, `nearestSocket`, `missingSocketBetween` y `OUTSIDE_ROOMS`.
  - `src/domain/cableRoute.ts`: `cableWaypoints`.
  - La regla en `connectCable`, como último rechazo, y `moveDeviceChecked`.
  - El guardado (`habitaciones` y `tomas` en los casos) y `labComparison`.
- El parámetro `room` del mensaje es el id de la habitación, o `outside-rooms`, así que la interfaz tiene que traducirlo a su nombre (T2).
- Verificador (ítems 1 y 3): pass, sin bloqueantes.
  - Con un laboratorio sin habitaciones, los resultados son idénticos byte a byte a los de la base: 24 laboratorios, 24 casos y 2581 `connectCable`.
  - «should-fix»: el validador aceptaba un cable cargado que la regla rechaza. Se arregló en `340f2cc` (`checkCableRoutes` en `labSchema`). Un caso editado a mano ya no carga, y el escritor de casos también lo rechaza.
- Revisión nativa escalada (`review-b059a43a84554750`, riesgo, legibilidad y fiabilidad): **aprobada y reconocida**. Avisos que no bloquean y que van con T3:
  - R2-001: `checkCableRoutes` construye un `Lab` con `as unknown as Lab`.
  - R2-002: un comentario del helper `house` en `cableSockets.test.ts:74` no coincide con lo que hace.
  - R2-003: `roomsRuleExtra.test.ts:68` reutiliza los ids de otra casa.
  - R3-001: `socketOnWall` acepta una toma en el centro de una habitación muy pequeña (de 2 × 12 o menos).
- 1180 tests y `tsc` limpio.

**L5 — T2 y T3, en paralelo en `.worktrees/`, integradas sin conflictos (`cae425f`).**
- **T2 (`9606100`).**
  - Placas de toma en la capa `.sockets`, entre las paredes y los cables.
  - El cable es una polilínea: un `line.cable` por tramo, con el tramo de la pared en `cable--hidden` (`stroke-dasharray` 8 7 y opacidad 0,45), y un solo elemento de clic (un `path` si el cable tiene recorrido).
  - El botón de borrar va en el punto medio del recorrido, y la animación del paquete y la vista previa siguen las tomas.
  - El mensaje traduce `room` con `src/ui/roomNames.ts`.
  - `move-device` usa `moveDeviceChecked`.
- **T3 (`5d4cab5`).**
  - Las cinco casas tienen `rooms` (iguales que las del plano, y hay un test que lo comprueba) y `sockets`, declarados después de `walls`.
  - Sin toma:
    - 18: los dormitorios (los portátiles van por WiFi).
    - 19: el dormitorio del fondo (el portátil va por WiFi; el caso «cablear el portátil es posible pero no basta» pasa a ser «se rechaza»).
    - 21: el dormitorio.
    - 22: los dormitorios delantero y del medio (la consola y el Portátil-1).
  - Se arreglaron los avisos de T1:
    - R2-001: el tipo `LabPlan` y `missingSocketBetween` sin cast.
    - R2-002 y R2-003, en los tests.
    - R3-001: `MIN_ROOM_SIDE` = 48.
  - README: sección «Paso de cables».
- **Decisión del orquestador sobre D124, para la casa 20.** No hay ningún cliente obligado a usar WiFi: el router está en el salón, y los cinco ordenadores, que solo van por cable, están en la oficina y en los dos dormitorios, así que todas las habitaciones con equipos necesitan toma. La cocina y el jardín se quedan sin toma. El rechazo de esa casa se comprueba con un portátil que el test pone en la cocina. S131 («alguna habitación») se cumple en las casas 18, 19, 21 y 22.
- Ajuste del texto (`9d95df1`): fuera de las habitaciones, el mensaje dice «el exterior» / "the outside", en lugar de «fuera de la casa no tiene toma». Antes se vio el test en RED.
- 1207 tests y `tsc` limpio.

**L6 — T4, en el navegador (inline: el verificador no pudo arrancar porque pide la política de subagentes en segundo plano).** Con ego-browser, solo con el DOM:
- Casa 19: 2 placas. El cable PC-1 → Router se acepta y se dibuja con 3 tramos y 1 zona de clic; el tramo oculto tiene `stroke-dasharray` «8px, 7px» y `stroke-opacity` 0,45.
- Casa 19: Portátil-1 → Router se rechaza y no añade ningún cable. El panel dice: «No se puede pasar el cable de Portátil-1 a Router: Dormitorio no tiene toma de pared. Conéctalo por WiFi.»
- Casa 22: Consola-1 → Router se rechaza con el mismo texto y «Dormitorio».
- Casa 18: Smart TV-1 → Router se acepta, con 3 tramos y el oculto discontinuo.
- Nivel 1: no hay capa de tomas.
- Sin errores de consola.
- No se comprobó en el navegador:
  - la animación del paquete (la cubren los tests);
  - el arrastre de un equipo hacia una habitación sin toma, que se frena en el borde con el aviso en pleno arrastre.

**L7 — El usuario lo prueba en local.**
- Informe: «Pero algo no se está haciendo, si yo conecto dos elementos, el cable va recto entre ellos, no sentra por la canaleta correspondiente y sale por la otra parte».
- Dónde: «Ha pasado con el primer royecto de todos de los desafios».
- Qué conectó: «El router con Internet».
- Causa: D119 dejaba el cable de la fibra fuera de la regla, así que iba recto. Se cambian D119, D122 y D123 (S132).
- Pide también: «las tomas de pared hay que destacarlas de alguna forma para que se vean claramente que existen, me han costado encontrarlas». Elige «Placa más grande y de color (Recomendado)» (S133).
- Hallazgo aparte, reproducido en el navegador: un laboratorio de una casa guardado por la versión anterior (sin `rooms` ni `sockets`) se recarga sin tomas y con cables rectos. Al recargar, la app abre el laboratorio guardado como laboratorio libre (`activeLevelId` vale `null`), así que se comporta igual que el laboratorio libre. No se arregla en T5; se le comenta al usuario.

**L8 — T5 hecha (`69df928`) y nueva observación del usuario.**
- T5:
  - La fibra pasa por la toma de la habitación del router: el tramo de la toma a Internet es el oculto, y si la habitación no tiene toma se rechaza.
  - Las placas son naranjas, de 22 × 18, con borde, el icono de un conector de red y el título «Toma de pared».
  - Diferencial contra `3a8e284`: solo cambian los `cableWaypoints` de las parejas con Internet en las cinco casas; nada cambia en los laboratorios sin habitaciones.
  - 1226 tests.
- El usuario: «He conectado televisor con el router y funciona, lo que no me gusta es sin terminar de soltar el cable en el router ya se pasa por la canaleta, haciendo que se pierda la visión del cable. Hasta que no se suelte el cable en la otra conexión que no se pase por la canaleta para tener el cable visible» (S134).
- Cambio: la vista previa de arrastre vuelve a ser siempre recta (D123 reescrita, T6).
- T6 (`ac8946c`): `previewRoute` devuelve siempre la recta del puerto al puntero. Los dos tests de la vista previa con ruta pasan a fijar la recta; se vio el RED antes del cambio. 1226 tests y `tsc` limpio.

**L9 — Pendiente que pide el usuario: «Hacemos la pendiente 1».** Son las casas guardadas antes de este cambio, que se recargan sin tomas. Para los cables imposibles elige «Quitarlos y avisar (Recomendado)» (S135). Va en la misma rama, dentro del PR #32, que todavía no está mergeado.

**L10 — T7 (`8fbbedd` y `6e3e3af`).**
- Qué hace:
  - `src/domain/planUpgrade.ts` (`upgradeHousePlan`) reconoce la casa por sus paredes, comparadas como conjunto, le pone sus `rooms` y `sockets` y quita, con `disconnectCable`, solo los cables que la regla rechaza.
  - `loadStartupLab` (`storage.ts`) la aplica al arrancar y la vuelve a guardar una sola vez.
  - `App` muestra el aviso «Se ha quitado 1 cable…» o «Se han quitado {count} cables…».
- Diferencial del worker contra `e6e935f`: solo cambian las casas a las que se les quitaron las tomas, y se les añade su plan con una sola escritura.
- El verificador independiente no pudo arrancar: pide la política de subagentes en segundo plano, y no se cambió. En su lugar, una revisión nativa escalada al ítem 1 (`review-a107043b2a120c45`, riesgo y fiabilidad):
  - Pidió una corrección, R3-001 (CRITICAL): con un caso en el enlace, la casa guardada se actualizaba y se reescribía antes de decidir, y el aviso se perdía.
  - Se corrigió en `6e3e3af`, con el test en RED primero: con un caso pendiente, la casa guardada solo se lee. Si el caso se rechaza, la casa se actualiza, con su aviso, la próxima vez que se abra.
  - El validador dirigido la aceptó y la revisión quedó **aprobada y reconocida**.
- Avisos que no bloquean, para más adelante:
  - R1-001: el `catch` de la carga de arranque. `saveLab` ya traga sus errores, así que solo afectaría a un fallo de lectura.
  - R1-002: reconocer la casa solo por sus paredes.
  - R1-003: no se guarda una copia del laboratorio anterior.

**L11 — Revisión de los avisos R1-001, R1-002 y R1-003 de `review-a107043b2a120c45` (rama `fix/carga-arranque`).** El usuario: «Vamos a revisar los 3 avisos menores».
- Elige arreglar solo «R1-001: errores al cargar (Recomendado)».
- R1-001: el escenario no podía darse, porque `saveLab` y `readStoredLab` ya tragan los errores del navegador. Aun así:
  - Se quitó de `loadStartupLab` el `try/catch` que no hacía nada y el comentario que contaba lo contrario.
  - Un test nuevo fija que, si el navegador rechaza la escritura, la casa se abre actualizada y el texto guardado no cambia.
- R1-002 (reconocer la casa también por sus equipos) y R1-003 (copia antes de actualizar) se descartan: el alumno no puede dibujar paredes, y una copia no serviría sin un botón para recuperarla.
- 1256 tests y `tsc` limpio.
