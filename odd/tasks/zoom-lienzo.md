# Net-Lab — Zoom y desplazamiento del lienzo

Especificación v1.0, sobre `feat/proyectos-estrellas` en `f401a43` (PR #25, apilado sobre el #24). Rama `feat/zoom-lienzo`.
Alcance: botones de zoom del lienzo, un tamaño mínimo legible y desplazarse por el plano arrastrando el fondo y con barras de scroll. Sirve para todos los niveles y para el modo libre.
Estado: el usuario aprobó S115–S118 (L1–L3). D96–D100 son decisiones del orquestador.

## Specs

**S115 — La petición.** «Igualmente se debería de poner un botón qe permita aumentar o disminuir el zoom por el canvas y permitir moverte por el canvas de alguna forma... Crees que también puede estar bien que si el canvas no entra simplemente tenga scroll como el lateral?»

**S116 — Moverse (reescrita en L8).** Primera elección: «Arrastrar el fondo vacío». Al probarlo, el usuario la retiró (L8): «el clic y arrastre lo que hace es seleccionar el texto, no mover el canvas. Pero esque además el clic y arrastre valía para conectar cables ethernet (se me habñia olvidado) por lo que esa funcionalidad se pisa, hay que ver otra forma de movernos por en canvas con el ratón». Nueva elección: «Botón «Mano» en los controles (Recomendado)». Descripción aceptada: «Un botón junto al zoom: mientras está activo, arrastrar mueve el plano; desactivado, todo funciona como siempre (cables, equipos). Visible y fácil de explicar en clase.»

**S117 — Tamaño mínimo.** «Sí: mínimo legible y scroll (Recomendado)». Descripción aceptada: «Al entrar se ajusta, pero nunca por debajo de un tamaño en el que se lean los nombres; si no entra, scroll.»

**S118 — Cómo se recorre.** «Arrastrando el fondo y con barras de scroll (Recomendado)». Descripción aceptada: «Las dos cosas: arrastrar como un mapa y, además, barras como el lateral, que también sirven con la rueda del ratón y el touchpad.»

## Decisiones

**D96 — La escala.**
- Al 100 %, una unidad del lienzo (1240×800) es un píxel CSS.
- «Ajustar» elige la escala con la que el lienzo entero cabe en la zona disponible, pero nunca menos que el **mínimo legible, el 60 %** (S117). Con el 55 % de un portátil de 14" los nombres todavía se leían; con el ~31 % de antes del panel compacto, no.
- Escalones de los botones: 60, 75, 90, 100, 125, 150 y 200 %. «+» y «−» pasan al escalón siguiente o anterior a partir de la escala actual, y se desactivan en los extremos.
- No hay zoom con Ctrl + rueda ni con pellizco (S116 no lo eligió).

**D97 — Los controles.** Un grupo pequeño en una esquina de la zona del lienzo, encima del plano pero sin tapar equipos al 100 %: «−» («Alejar» / "Zoom out"), el porcentaje actual como texto (anunciado con `aria-live="polite"`), «+» («Acercar» / "Zoom in") y «Ajustar» («Ajustar al espacio» / "Fit to space"). Son botones de verdad, accesibles con el teclado y con nombre accesible.

**D98 — Desplazarse (reescrita en L8).**
- La zona del lienzo tiene `overflow: auto`: cuando el plano escalado no cabe, aparecen las barras, y la rueda del ratón y el touchpad lo desplazan de forma nativa (S118).
- **Arrastrar el fondo ya no desplaza nada.** Sin la mano, todos los gestos del puntero funcionan exactamente como antes de esta rama: arrastrar equipos, tirar cables desde un puerto y pulsar el fondo para deseleccionar.
- **Botón «Mano»** en el grupo de zoom, con `aria-pressed` y nombre accesible «Mover el plano» / "Pan the plan".
  - Activo: arrastrar en cualquier punto del plano, también sobre equipos, puertos o cables, solo lo desplaza. No mueve equipos, no empieza cables y no cambia la selección.
  - El cursor es `grab` / `grabbing`.
  - Se desactiva al pulsarlo otra vez o con Escape.
  - Solo está habilitado cuando hay algo que desplazar. Si el plano deja de desbordar (por ejemplo, con «Ajustar»), se apaga solo.
  - Vuelve a apagarse al cargar un laboratorio nuevo, como la escala (D100).
- Arrastrar sobre el lienzo nunca selecciona texto: `user-select: none` en la zona del lienzo.

**D99 — Las coordenadas.** Arrastrar equipos, tirar cables (también por clics), soltar desde la paleta, los tooltips y los marcadores tienen que caer exactamente donde está el puntero con cualquier escala y cualquier desplazamiento. Toda conversión entre el puntero y el lienzo pasa por una sola función, probada con escalas y desplazamientos distintos.

**D100 — Cuándo se reinicia.** La escala no se guarda. Al cargar un laboratorio nuevo (entrar en un nivel, abrir el ejemplo, importar, empezar de cero), vuelve a «Ajustar». Deshacer y rehacer no la cambian. Al cambiar el tamaño de la ventana estando en «Ajustar», se vuelve a ajustar; si el alumno eligió una escala, se mantiene.

## No objetivos

Zoom con la rueda o con pellizco. Guardar la escala. Minimapa. Paredes (es otro PR).

## Tasks

| ID | Specs | Ruta | Commit |
| --- | --- | --- | --- |
| T1 — Escala, controles de zoom, mínimo legible, scroll y arrastrar el fondo, con las coordenadas correctas | S115–S118, D96–D100 | worker | d322b5f, 71f1d04 |
| T3 — Quitar el arrastre del fondo, botón «Mano», sin selección de texto y los avisos de L7 | S116, S118, D96, D98 | worker | 37d1efc |
| T2 — Comprobación en navegador (ego-browser, 1482×745) | S115–S118 | inline | 71f1d04 |

## Log

**L1 — Petición (usuario, verbatim).** «Ahora está mucho mejor. Igualmente se debería de poner un botón qe permita aumentar o disminuir el zoom por el canvas y permitir moverte por el canvas de alguna forma... Crees que también puede estar bien que si el canvas no entra simplemente tenga scroll como el lateral?»

**L2 — Cuestionario (usuario).** Entrega: «Push y PR ya; el zoom en otra rama (Recomendado)» (el PR #25 se abrió). Moverse: «Arrastrar el fondo vacío». Tamaño mínimo: «Sí: mínimo legible y scroll (Recomendado)».

**L3 — Aclaración (usuario).** «Arrastrando el fondo y con barras de scroll (Recomendado)».

**L4 — T1 hecha (d322b5f).** 1000 tests, `tsc` limpio, build OK.
- Una sola conversión de coordenadas, `clientToCanvas` (D99).
- La escala vuelve a «Ajustar» al entrar en un nivel, abrir el ejemplo, empezar de cero, importar o abrir un enlace `#c=`.
- Hubo que reescribir dos aserciones de `classroomFit`, porque el marco y el borde pasaron de `.canvas` a `.canvas-zone__viewport`.

**L5 — Comprobación en navegador (T2, ego-browser, 1482×745, casa 18).**
- Al entrar: 60 % (el ajuste da menos y manda el mínimo legible), con scroll vertical de 39 px.
- Arrastrar el fondo al 100 % desplaza 80 px.
- Arrastrar un switch al 125 %, con el plano desplazado 60 px en horizontal y 120 px en vertical, lo deja exactamente en el punto de destino, (338, 431).
- Al 150 % se llega a la esquina de arriba a la izquierda, y «Ajustar» vuelve al 60 %.
- Defecto encontrado: el plano más angosto que su marco quedaba pegado a la izquierda. Arreglado en `71f1d04` (marco `display: flex` y `.canvas { margin: auto; flex: none }`, con un test que primero falló, RED observado): ahora queda centrado, con 250 y 265 px a cada lado.
- No se midió 1280×720 con el zoom: la emulación de ego-browser no deja hacer capturas.

**L6 — Verificador independiente (ítem 3 de riesgo).** Resultado: **pass con notas**.
- Se cumplen S115–S118 y D96–D100. La conversión de coordenadas es una sola y, al 100 %, coincide con la de antes.
- Advertencia: una pulsación en el fondo soltada **fuera del plano** antes del umbral quedaba viva, y el siguiente arrastre sobre el plano lo desplazaba con ese inicio viejo; el verificador lo reprodujo con −200 px. Se arregló en `d2bbd8f`: `pointerup` y `pointercancel` en `window` descartan la pulsación pendiente.
- Se añadió `canvasPointerOffset.test.tsx` con sus tres pruebas, que cubren un plano centrado (no empieza en el origen de la pantalla), el umbral de 4 px y una pulsación sobre un cable, más el caso del fallo. Ese caso falló primero (RED, 200 en lugar de 0).
- 1004 tests.
- Queda sin comprobar en el navegador si los controles tapan un equipo en la esquina de abajo a la derecha al 100 %.

**L7 — Revisión nativa escalada (`review-312a35f86b5fd84c`, riesgo, legibilidad y fiabilidad).** Quedó **aprobada y reconocida**. Dejó 3 avisos que no bloquean y que quedan como trabajo pendiente:
- R3-001: «Ajustar» mide sin contar la barra de scroll mientras el plano desborda, así que puede quedarse un 1 % corto.
- R3-002: una pulsación que sale del plano antes del umbral y vuelve a entrar con el botón pulsado da un salto.
- R2-001: el fake de layout de `canvasPointerOffset.test.tsx` duplica el de `canvasFrame.ts`; habría que dejar que `canvasFrame` acepte un origen.

**L8 — Fallo encontrado al probar (usuario, verbatim).** «Hay un fallo enorme, el clic y arrastre lo que hace es seleccionar el texto, no mover el canvas. Pero esque además el clic y arrastre valía para conectar cables ethernet (se me habñia olvidado) por lo que esa funcionalidad se pisa, hay que ver otra forma de movernos por en canvas con el ratón». Elección: «Botón «Mano» en los controles (Recomendado)».
- Causa de la selección de texto: el lienzo no tenía `user-select: none`. En una ventana donde el plano casi cabe no hay nada que desplazar, así que solo quedaba la selección.
- Se reescriben S116 y D98. T3 incluye además los avisos de L7: R3-001 («Ajustar» sin contar la barra de scroll), R3-002 (desaparece al quitar el arrastre del fondo) y R2-001 (`canvasFrame` acepta un origen y \`canvasPointerOffset\` lo reutiliza).

**L9 — T3 hecha (37d1efc) y comprobada en navegador (ego-browser, 1482×745, casa 18).** 1014 tests, `tsc` limpio, build OK.
- **Sin la mano, al 60 %:** arrastrar del WAN del router al WAN de Internet crea el cable. Arrastrar sobre el plano no selecciona texto (selección de 0 caracteres) ni desplaza nada.
- **Con la mano, al 100 %:**
  - Arrastrar el fondo desplaza el plano 90 px.
  - Un arrastre que empieza sobre un puerto LAN del router lo desplaza 50 px más y no crea ningún cable.
  - Escape apaga la mano, y «Ajustar» vuelve al 60 %.
- La captura del botón falló dos veces (ego-browser); queda para que la vea el usuario.
- Nota: ego-browser y `job_stop` no matan el proceso hijo de vite. Hay que cerrarlo por el PID del puerto.

**L10 — Verificador y revisión nativa de T3.** El verificador dio **pass con notas**: sin la mano, todos los gestos son idénticos a los de `0232262`, con las mismas aserciones en la base y en HEAD. La revisión nativa escalada (`review-cc69f0c307601539`) quedó **aprobada y reconocida**; el primer intento se cortó porque el revisor de riesgo devolvió un JSON incompleto, y la segunda captura pasó.
- Arreglado en `96b400e`: A1 / R3-001, Escape **en medio** de un arrastre con la mano seguía desplazando el plano y el clic al soltar deseleccionaba. Ahora, apagar la mano por cualquier vía termina el arrastre, y ese clic se descarta una vez. Hay un test que primero falló (RED, 100 en lugar de 20). 1015 tests, `tsc` y build OK.
- Decisiones del orquestador sobre las otras notas: soltar un equipo desde la paleta con la mano activa (A2) y borrar el cable seleccionado con Supr (A3) **siguen funcionando**. Son acciones explícitas que no son un arrastre sobre el plano, y D98 solo habla de arrastres. Que el resaltado de los puertos aparezca al pasar por encima (A4) es solo visual y se queda.

**L11 — Revisión nativa de toda la rama (`review-8716191287317385`, legibilidad y fiabilidad).** Quedó **aprobada y reconocida**, con 5 avisos que no bloquean. Se arreglaron en `35ee794`:
- R3-001: el lienzo observa su propia zona con `ResizeObserver`, así que plegar el panel del nivel o abrir y cerrar su enunciado vuelve a ajustar el zoom (solo en «Ajustar») y actualiza la mano.
- R2-002: se quitó una aserción que no comprobaba nada.
- R2-004: se quitaron dos funciones exportadas sin uso.
- 1020 tests.

Quedan como refactor pendiente:
- R2-001: la regla «con la mano no reacciona nada» está repetida en cada manejador.
- R2-003: el fake de jsdom está duplicado en varios archivos de test.

**L12 — Visto bueno (usuario, verbatim).** «Perfecto, me gusta más así». Se hace push de `feat/zoom-lienzo` y PR apilado sobre el #25.

**L13 — Refactor pendiente de L11, hecho en `refactor/zoom-y-panel`.**
- R2-001: la regla de la mano vive en un solo sitio de `LabCanvas.tsx`. Son dos predicados derivados, `editingPaused` (ocupado o con la mano) y `handIsOn` (solo la mano), con un comentario que da la regla y las cinco excepciones deliberadas. Los guardas se reescriben sin cambiar el orden de `stopPropagation` y `return`. Se descartaron, a propósito, un listener en fase de captura y `pointer-events` en CSS: cambiarían el hover y el orden de los eventos.
- R2-003: `src/ui/__tests__/domFakes.ts` reúne `install`/`define`/`restore` y los fakes de captura del puntero y `elementFromPoint`. Sustituye las siete copias de seis tests y de `canvasFrame.ts`.
- El test pendiente, «un enunciado abierto que se conserva al plegar», ya existía: `levelPanelCompact.test.tsx:205`, que lo afirma en :232-233. No se duplicó.
- 1120 tests, la misma cifra que antes; `tsc` limpio.
