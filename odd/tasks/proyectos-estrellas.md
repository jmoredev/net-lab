# Net-Lab — Proyectos: objetivos de buen diseño y estrellas

Especificación v1.0, sobre `feat/proyectos-casa` en `ee9c1d6` (PR #24, todavía sin mergear: este PR va apilado encima). Rama `feat/proyectos-estrellas`.
Alcance: objetivos opcionales de «buen diseño» en los proyectos, una valoración de 1 a 3 estrellas con la mejor marca guardada, y un tipo de objetivo nuevo, «por cable». Es el primero de tres PR (S110): después vendrán las paredes y más proyectos.
Estado: el usuario aprobó S110–S113 (L1–L2). D89–D94 son decisiones del orquestador.

## Specs

**S110 — Las mejoras y su orden.** Mejoras elegidas: «Objetivos de buen diseño», «Valoración con estrellas», «Paredes que restan alcance» y «Más proyectos». Orden: «Estrellas → paredes → más proyectos (Recomendado)». Descripción aceptada: «Las casas nuevas se diseñan ya con paredes y estrellas, sin rehacerlas.» Este PR cubre solo las dos primeras.

**S111 — Buen diseño, opcional.** «No: son la segunda estrella (Recomendado)». Descripción aceptada: «Se gana cuando todo navega; los objetivos de buen diseño aparecen aparte como «Buen diseño» y dan estrellas. Nadie se queda atascado.»

**S112 — Las estrellas.** «Navega / buen diseño / sin material de sobra (Recomendado)». Descripción aceptada: «★ todo navega; ★★ y se cumplen los objetivos de buen diseño; ★★★ y sin switches ni repetidores de más. Se guarda la mejor marca y se ve en la tarjeta.» Vista previa aceptada:

```
★☆☆  Todo navega
★★☆  + Buen diseño
      · La consola, por cable
      · La impresora, con IP fija
      · La Smart TV, por 5 GHz
★★★  + Sin material de sobra
      · Como mucho 1 switch y 1 repetidor
```

**S113 — Tipos de objetivo de buen diseño.** Elegidos:
- «Mejor por cable»: «La consola o el PC de juegos navega por cable, no por WiFi (latencia). Tipo de objetivo nuevo.»
- «IP fija para lo compartido»: «La impresora con una IP manual dentro de la red, para que todos la encuentren. Ya existe el objetivo.»
- «Banda rápida»: «La Smart TV navega por 5 GHz (vídeo en streaming). Ya existe el objetivo.»
- «Nombres claros»: «Equipos renombrados con sentido («Impresora-Estudio»). Ya existe el objetivo.»

**S114 — El lienzo en un portátil de 14 pulgadas.** «He abierto el primer proyecto del piso de estudiantes y casi no se me ve en canvas en mi portatil de 14 pulgadas. Hay tanto texto explicativo arriba que lo otro se achica mucho». Solución elegida: «Panel compacto y plegable (Recomendado)». Descripción aceptada: «Una cabecera de 1–2 filas: título, dificultad, «2/4 objetivos» y ★☆☆; los objetivos como fichas pequeñas en una fila. El enunciado se despliega con «Ver enunciado» (abierto al entrar) y un botón pliega todo a una línea. El lienzo pasa de ~250 a ~550 px.»

## Decisiones

**D89 — Solo los proyectos.** Las estrellas y los objetivos de buen diseño son solo de los niveles con `category: 'project'`. Los 17 desafíos clásicos no cambian: ni objetivos, ni tarjeta, ni progreso.

**D90 — Objetivo nuevo `wired-online`.** `{ kind: 'wired-online'; deviceId }` se cumple cuando el equipo navega y su salida a Internet empieza por un cable, no por la WiFi. Si un equipo está cableado y además unido a la WiFi, cuenta el camino que usa de verdad el dominio (`computeStatus` / `path.ts`). Texto: «{name} navega por cable» / "{name} browses over a cable".

**D91 — Los datos del nivel.** `Level` gana dos campos opcionales, solo en los proyectos:
- `designGoals?: Goal[]`: los objetivos de buen diseño, que se evalúan con `evaluateGoals` igual que los demás.
- `materialLimit?: { switch: number; repeater: number }`: cuántos switches y repetidores puede añadir el alumno sin que sobren.
`goals` sigue siendo lo obligatorio para ganar (S111).

**D92 — Cómo se calculan las estrellas.** `starsOf(level, lab)` devuelve 0, 1, 2 o 3, y es acumulativo:
- 1: todos los `goals` cumplidos.
- 2: además, todos los `designGoals`.
- 3: además, el número de switches y repetidores que hay en el laboratorio y no estaban en el `startLab` no supera `materialLimit`.
Los cables no cuentan. Es una función pura del dominio, con sus tests.

**D93 — Los objetivos de cada casa.** Propuesta del orquestador, dentro de los tipos de S113. Cada objetivo tiene que poder cumplirse a la vez que los demás y que el límite de material, con los equipos fijos donde están. Si alguno es imposible (por ejemplo, una TV fija a más de 270 del router no puede ir por 5 GHz), el worker lo cambia por otro de los cuatro tipos de S113 y lo informa.
- 18 «El piso de estudiantes»: la Smart TV por cable; los dos portátiles con nombres claros («Portátil-Ana» y «Portátil-Leo» / "Laptop-Ana" y "Laptop-Leo"). Material: 0 switches y 0 repetidores.
- 19 «La casa familiar»: la consola por cable; la impresora con IP fija; la Smart TV por 5 GHz. Material: 0 switches y 1 repetidor.
- 20 «La casa con oficina»: la consola por cable; la impresora con IP fija; la impresora con nombre claro («Impresora-Oficina» / "Printer-Office"). Material: 1 switch y 1 repetidor.
Cada casa tiene un test de resolubilidad que llega a las 3 estrellas.

**D94 — La interfaz.**
- El panel de objetivos de un proyecto muestra los objetivos obligatorios, debajo una sección «Buen diseño» con los suyos (marcados como opcionales), una línea de material («Como mucho 1 switch y 1 repetidor») y las estrellas actuales (★★☆). Todo es accesible: las estrellas tienen texto («2 de 3 estrellas»), no solo símbolos ni color.
- Al superar el proyecto, el aviso dice las estrellas conseguidas y qué falta para la siguiente.
- La mejor marca de cada proyecto se guarda en el progreso con un campo nuevo y opcional. Un progreso guardado antes de este cambio se sigue leyendo, y un valor inválido se descarta como ya se hace con los ids.
- La tarjeta del proyecto en el diálogo de Desafíos muestra su mejor marca.
- El README lo documenta.

**D95 — El panel compacto (S114).** Es el mismo `GoalsPanel` para todos los niveles, clásicos y proyectos.
- **Cabecera** de una fila: título, insignia de dificultad (y la etiqueta «Proyecto» si lo es), progreso «2/4 objetivos» / "2/4 goals", las estrellas con su texto (solo en los proyectos, D89) y dos botones con `aria-expanded`: «Ver enunciado» / «Ocultar enunciado» y «Plegar» / «Desplegar».
- **Enunciado**: el texto del nivel y «Qué vas a practicar». Está abierto al entrar en un nivel y se puede cerrar; ese estado no se guarda.
- **Objetivos**: fichas compactas que se reparten en filas por el ancho disponible, sin dejar vacía la mitad derecha. Cada ficha conserva su texto de estado («Pendiente», «Conseguido», «Estás aquí»), porque el color solo no llega a un lector de pantalla. En los proyectos, «Buen diseño» (opcional) y la línea de material van en la misma zona, separados por su título.
- **Plegado**: el panel se reduce a la cabecera.
- **Medida en un portátil de 14 pulgadas** (1482×745 y 1280×720): plegado, el panel ocupa como mucho ~70 px de alto; desplegado con el enunciado cerrado, como mucho ~160 px; con el enunciado abierto, como mucho ~230 px. El lienzo usa el alto que queda.
- El aviso de nivel superado, sus botones y todos los textos y comportamientos que ya existen no cambian, salvo su disposición.

## No objetivos

Paredes (segundo PR de S110). Casas nuevas (tercer PR). Estrellas en los desafíos clásicos. Contar los cables como material.

## Tasks

| ID | Specs | Ruta | Commit |
| --- | --- | --- | --- |
| T1 — Dominio: `wired-online`, `designGoals`, `materialLimit`, `starsOf` y los objetivos de las tres casas | S111–S113, D89–D93 | worker | 5038e19 |
| T2 — Interfaz: sección «Buen diseño», estrellas en el panel, el aviso y la tarjeta, progreso guardado, textos, README | S111, S112, D94 | worker | e6a7994 |
| T3 — Panel del nivel compacto y plegable | S114, D95 | worker | 97879c1 |

## Log

**L1 — Petición (usuario, verbatim).** «Perfecto, me gusta mucho, ahora hay que iterar sobre esto para mejorar los proyectos». Entrega: «PR ahora y mejoras en otra rama (Recomendado)». Mejoras: «Objetivos de buen diseño», «Valoración con estrellas», «Paredes que restan alcance», «Más proyectos».

**L2 — Cuestionario (usuario).** Orden: «Estrellas → paredes → más proyectos (Recomendado)». Buen diseño: «No: son la segunda estrella (Recomendado)». Estrellas: «Navega / buen diseño / sin material de sobra (Recomendado)». Tipos: «Mejor por cable», «IP fija para lo compartido», «Banda rápida», «Nombres claros».

**L3 — T1 hecha (5038e19).** Ninguno de los objetivos de D93 tuvo que cambiar; las tres casas llegan a las 3 estrellas en los tests de resolubilidad. 937 tests.
- `wired-online` sigue a `findHops`: una consola cableada **a través de un switch** y unida además a la WiFi sale por la radio (1 salto contra 2) y no cuenta como cable. Cableada directa al router, cuenta como cable. Para que cuente, basta con desconectarle la WiFi.

**L4 — T2 hecha (e6a7994).** Sección «Buen diseño» opcional, línea de material, estrellas accesibles, aviso con lo que falta, mejor marca guardada (`mejores`, opcional) y estrellas en la tarjeta. 958 tests.
- Arreglo de D93: `DeviceNames` lleva una palabra que no es un tipo de equipo, `office`, para que el inglés diga "Printer-Office".

**L5 — Revisión nativa (`review-c968214663b8506f`, riesgo, legibilidad y fiabilidad).** Quedó **aprobada y reconocida**, con 6 avisos que no bloquean. Se arreglaron en `71403db`:
- R3-001: la línea de material dice también el tipo que no se permite («Sin switches y como mucho 1 repetidor»).
- R2-002 y R3-002: `starsOf` devuelve 0 para lo que no es un proyecto.
- R3-003: `withBestStars` devuelve el mismo objeto cuando no hay cambio, y `isProjectLevel` es una sola definición compartida.
- R2-003: el test vuelve a renderizar con la marca ya guardada.
Queda abierto, a propósito, R2-001: `DeviceNames` lleva \`office\`, una palabra que no es un tipo de equipo.

962 tests, `tsc` limpio, build OK.

**L6 — El lienzo en 14 pulgadas (usuario).** «He abierto el primer proyecto del piso de estudiantes y casi no se me ve en canvas en mi portatil de 14 pulgadas. Hay tanto texto explicativo arriba que lo otro se achica mucho, Puedes usar ego-browser para visualizar correctamente la web».
- Medido con ego-browser en 1482×745: la cabecera ocupa 67 px, el panel del nivel 373 px y el cuerpo con el lienzo 305 px. El panel solo usa la mitad izquierda del ancho.
- Elección del usuario: «Panel compacto y plegable (Recomendado)» (S114, D95, T3).

**L7 — T3 hecha (97879c1).** 971 tests, `tsc` limpio, build OK; ningún test existente tuvo que cambiar. Medido con ego-browser (alto del panel / del cuerpo con el lienzo, en px):

| Ventana | Casa | Enunciado abierto | Enunciado cerrado | Plegado |
| --- | --- | --- | --- | --- |
| 1482×745 | 18 | 181 / 497 | 109 / 570 | 45 / 633 |
| 1482×745 | 19 | 212 / 466 | 139 / 539 | 45 / 633 |
| 1280×720 | 18 | 204 / 449 | 131 / 522 | 45 / 608 |

Antes eran 373 / 305 en 1482×745. Todo cumple los límites de D95.
- Nota del worker: los botones del panel miden 32 px, por debajo de la regla de 40 px de D61, para no robar alto al lienzo. El test `panelLegibility` no revisa esta banda.

**L8 — Revisión nativa de T3 (`review-70fbe14d3780a517`, legibilidad y fiabilidad).** Quedó **aprobada y reconocida**, con 3 avisos que no bloquean. Se arreglaron en `5f3aa23`:
- R3-001: el aviso de nivel superado (`role=status`) y sus botones quedan fuera de la parte que se pliega, así que se ven y se anuncian aunque el panel esté plegado. Con el nivel superado, el panel plegado supera los ~70 px de D95: es el precio de que el aviso no se pierda.
- R2-001 y R3-002: plegado, el panel solo muestra «Desplegar» y no hay ningún `aria-controls` que apunte a un enunciado que no está en pantalla.

973 tests.

**L9 — Visto bueno (usuario, verbatim).** «Ahora está mucho mejor.» Entrega: «Push y PR ya; el zoom en otra rama (Recomendado)». El zoom y el desplazamiento del lienzo van en una feature aparte.
