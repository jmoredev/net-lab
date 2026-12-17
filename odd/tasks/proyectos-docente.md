# Net-Lab — Proyectos del docente: casa vacía, requisitos de colocación y enunciado en PDF

Especificación v1.0, rama `feat/proyectos-docente`, desde `main` en `80563ab`.
Alcance: el docente diseña un proyecto sobre una casa existente, monta su solución y lo comparte con la casa vacía y la lista de requisitos (qué equipo, en qué habitación y cómo se conecta). El enunciado de cualquier nivel, caso o misión se puede sacar en PDF.
Estado: el usuario eligió las opciones de S150–S153 (L2). D143 en adelante son decisiones del orquestador; el usuario puede corregirlas.

## Specs

**S149 — La petición.** «QUiero añadir una nueva funcionalidad y es que se pueda diseñar un proyecto con requisitos para que lo resuelva el alumnado. Se parte de una configuración es estancia ya existente (piso estudiante, oficina etc) y el docente puede poner los requisitos que quieren que cumplas los alumnos desde 0, incluidos los equipos que hay que poner y donde colocarlos (por ejemplo, tv en la cocina, ordenador portátil en el estudio, etc) De tal forma que el alumnado recibe únicamente la estancia vacía y la lista de requisitos. Para que también les sea más sencillo, el enunciado con la lista de reqiusitos de debe de poder exportar a pdf para dárselo al alumnado. Incluso el alumnado al compartirle el caso y cargar el proyecto que pueda descargar elenunciado en pdf (esto se debe de poder aplicar a todos los proyectos, los de ejemplo actuales también)»

**S150 — Cómo define el docente los requisitos.** Opción elegida: «Monta la solución y se vacía al exportar (recomendado)». Descripción aceptada: «Coloca los equipos en la casa (TV en la cocina…). Al exportar, cada equipo retirado se convierte en un requisito «Smart TV en la cocina que navega», que se puede editar. La solución del docente demuestra que el proyecto se puede resolver.»

**S151 — Qué recibe el alumnado.** Opción elegida: «El docente decide equipo a equipo (recomendado)». Descripción aceptada: «Para cada equipo: «se queda fijo en el plano» o «lo coloca el alumno» (y pasa a ser requisito). Las paredes, las tomas y el nodo Internet siempre se quedan.»

**S152 — Cómo se genera el PDF.** Opción elegida: «Imprimir → «Guardar como PDF»». Descripción aceptada: «Sin dependencias. Abre el diálogo de impresión del navegador con una hoja preparada (puede incluir el plano de la casa). Exige un clic más del usuario.»

**S153 — Dónde hay PDF.** Opción elegida: «Todo: los 22 desafíos y las misiones». Descripción aceptada: «Los 17 clásicos, las 5 casas de «Proyectos» y cualquier caso o misión que se abra.»

## Decisiones

**D143 — Punto de partida: «Diseñar proyecto».** `Más opciones` → `Diseñar proyecto` abre un diálogo con las cinco casas de «Proyectos». Elegir una carga, con la misma confirmación que `Cargar ejemplo`, un laboratorio libre (ningún nivel activo, nada con candado) con el plano de esa casa —habitaciones, muebles, nombres, paredes y tomas—, el nodo Internet y el router de la casa en su sitio. Todo se mueve y se borra: es el taller del docente.

**D144 — El plano viaja con el laboratorio.** El `Lab` suma un campo opcional `plan` con el id de la casa (el `LevelId` del proyecto). Los laboratorios de las cinco casas lo llevan. Se guarda en `localStorage`, viaja en el caso (`casa`) y es lo que dibuja el plano (muebles, nombres de habitación) y lo que nombra las habitaciones cuando no hay nivel activo. Un `plan` desconocido se rechaza al leer el caso (`esquema-invalido`) y se descarta al leer el laboratorio guardado. Sin `plan`, todo es exactamente como hoy.

**D145 — Requisito de colocación.** Un objetivo nuevo, `placed`: `{ kind: 'placed', deviceKind, roomId, via, count }`, con `deviceKind` entre los clientes (`laptop`, `desktop`, `phone`, `tv`, `console`, `printer`), `via` ∈ `online` (llega a Internet) | `wired` (por cable) | `wifi` (por WiFi, cualquier banda) | `5ghz` (por WiFi en 5 GHz), `count` de 1 a 9. Se cumple cuando hay al menos `count` equipos de ese tipo cuyo centro cae en esa habitación (`deviceRoom`) y que cumplen la condición. Solo existe en un laboratorio con `plan` y habitaciones. Frase: «Una Smart TV en la cocina que llegue a Internet», «2 portátiles en el estudio conectados por cable», «Un móvil en el dormitorio conectado por WiFi en 5 GHz». Cuenta dentro del tope de 12 objetivos; dos requisitos con los mismos `deviceKind`, `roomId` y `via` son el mismo y no se repiten. Puede ir también en «Buen diseño».

**D146 — Formato del caso.** Payload: `casa: "<LevelId>"` junto al laboratorio y el objetivo `{ "k": "equipo", "tipo": "<DeviceKind>", "hab": "<roomId>", "via": "...", "n": 1 }`. Un caso sin `casa` ni requisitos de colocación se codifica byte a byte como hoy (versión 1). Un caso que los usa se escribe con versión 2; el lector acepta 1 y 2, y un caso v2 sin ellos se lee igual. Un `hab` que no es una habitación del laboratorio, un `tipo` que no es cliente o `n` fuera de rango son `esquema-invalido`. Los enlaces y archivos ya publicados siguen abriendo igual.

**D147 — «Entregar la casa vacía».** En `Compartir caso`, con un laboratorio que tiene `plan`, aparece la casilla `Entregar la casa vacía`. Al marcarla, cada equipo (menos el nodo Internet) ofrece `Se queda` o `Lo coloca el alumno` (por defecto: el router se queda, el resto lo coloca el alumno). Lo que se queda conserva la casilla de `Equipos fijos`. Los clientes que coloca el alumno se agrupan por tipo, habitación y condición en requisitos derivados; la condición sale del montaje: cable si navega por cable, WiFi si navega por WiFi, «llega a Internet» si no navega, con el aviso «En tu montaje, Portátil-1 no llega a Internet.». Los requisitos derivados se editan (condición, cantidad) y se quitan como cualquier objetivo. Los switches, repetidores y routers que coloca el alumno no generan requisito: los cuenta el material. Los objetivos que nombran un equipo retirado se dejan fuera con un aviso. El caso exportado lleva el plano, las paredes, las habitaciones, las tomas, el nodo Internet y los equipos que se quedan, sin los cables que tocaban un equipo retirado. El laboratorio del docente no cambia.

**D148 — La hoja del enunciado.** `Enunciado en PDF` llama a `window.print()` con una hoja preparada que solo se ve al imprimir (`@media print`): título, insignia de dificultad o «Proyecto» (en un nivel), autor (en un caso), enunciado o consigna, «Qué vas a practicar» (en un nivel), los objetivos numerados con la misma frase del panel, «Buen diseño (opcional)», la línea de material y, si el laboratorio tiene `plan`, la lista de habitaciones de la casa. Junto al botón, una línea dice «En el diálogo de impresión, elige «Guardar como PDF».». No se dibuja el plano (queda como mejora posible).

**D149 — Dónde está el botón.** En `Más opciones` → `Enunciado en PDF`, habilitado con un nivel abierto (los 22) o con un caso abierto que tenga título o misión; deshabilitado en el modo libre sin caso. En `Compartir caso`, el botón `Enunciado en PDF` imprime la misión tal como está en el diálogo (sin exportar). En `Entregar solución` el alumno usa el del menú.

## Tasks

| ID | Specs | Ruta | Commit |
| --- | --- | --- | --- |
| T1 — Hoja del enunciado e impresión: niveles, casos y misiones; botón en `Más opciones` y en `Compartir caso`; i18n | S152, S153, D148, D149 | worker A (worktree `.wt/pdf`), test primero (RED 8/8 observado, 1454 tests en verde) | 4aa2a5a, c94819d, 8b88269 |
| T2 — Dominio: `plan` en el laboratorio (casas, guardado, caso `casa`), objetivo `placed` (evaluar, frase, codificar/leer, versión 2), plano dibujado desde `plan`, `Diseñar proyecto` | S149–S151, D143–D146 | worker B (worktree `.wt/plan`), test primero (RED por regla observado); Risk: item 3 (formato del caso, commit propio 6ae8231); fusión con T1: plano desde `lab.plan` en la hoja, menú de 8 opciones; 1496 tests en verde | f6fcf61, 2d65f32, 6ae8231, 4c3524d, 117bb1b, fusión |
| T3 — UI: `Entregar la casa vacía`, requisitos derivados y editables en el constructor, aviso de montaje, caso exportado vacío; integración con la hoja del enunciado | S150, S151, D145, D147 | tras T1+T2: T3a constructor del requisito de colocación y T3b «Entregar la casa vacía», workers en paralelo | |
| T4 — README, verificación independiente (item 3) y navegador | S149–S153 | inline + gentle-ai-verify | |

## Log

**L1 — Petición original (verbatim).** «QUiero añadir una nueva funcionalidad y es que se pueda diseñar un proyecto con requisitos para que lo resuelva el alumnado. Se parte de una configuración es estancia ya existente (piso estudiante, oficina etc) y el docente puede poner los requisitos que quieren que cumplas los alumnos desde 0, incluidos los equipos que hay que poner y donde colocarlos (por ejemplo, tv en la cocina, ordenador portátil en el estudio, etc) De tal forma que el alumnado recibe únicamente la estancia vacía y la lista de requisitos. Para que también les sea más sencillo, el enunciado con la lista de reqiusitos de debe de poder exportar a pdf para dárselo al alumnado. Incluso el alumnado al compartirle el caso y cargar el proyecto que pueda descargar elenunciado en pdf (esto se debe de poder aplicar a todos los proyectos, los de ejemplo actuales también)»

**L2 — Decisiones del usuario.** 1. «Monta la solución y se vacía al exportar (recomendado)». 2. «El docente decide equipo a equipo (recomendado)». 3. «Imprimir → «Guardar como PDF»». 4. «Todo: los 22 desafíos y las misiones».

**L3 — Evidencia.** T1 y T2 fusionados en `feat/proyectos-docente`; suite 1496/1496, typecheck y build en verde. Feasibility de `placed` (worker B): toma en la habitación del router para todas las vías; `wired` además toma en la habitación destino salvo que sea la del router; router fijo → imposible, libre → necesita moverlo.
