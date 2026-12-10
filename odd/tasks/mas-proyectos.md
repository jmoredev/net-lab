# Net-Lab — Más proyectos: dos casas nuevas

Especificación v1.0, rama `feat/mas-proyectos`, apilada sobre `feat/paredes` (PR #28, sin mergear todavía) porque las casas nuevas ya llevan paredes.
Alcance: dos proyectos nuevos, «La casa de los abuelos» y «El piso compartido grande», con paredes, objetivos de buen diseño y estrellas. Es el tercero de los tres PR de S110 (`odd/tasks/proyectos-estrellas.md`).
Estado: el usuario aprobó S123–S126 (L1–L3). D109–D116 son decisiones del orquestador.

## Specs

**S123 — La mejora.** La última de las mejoras elegidas en S110: «Más proyectos». Descripción aceptada entonces: «Las casas nuevas se diseñan ya con paredes y estrellas, sin rehacerlas.»

**S124 — Cuántas.** «2 casas (Recomendado)». Descripción aceptada: «PR más chico y fácil de revisar; más adelante se pueden sumar otras.»

**S125 — Cuáles.** «Abuelos + piso compartido». Descripción aceptada: «Las dos medias; el estudio queda para después.» Las dos casas, con sus descripciones aceptadas:
- «La casa de los abuelos (medio)»: «Casa alargada con muchas paredes: dónde poner el repetidor y qué llevar por cable.»
- «El piso compartido grande (medio)»: «Muchos equipos y habitaciones: un switch para el salón y la WiFi para los cuartos.»

**S126 — Equipos.** «Solo los que ya hay (Recomendado)». Descripción aceptada: «Router, switch, portátil, ordenador, móvil, repetidor, Smart TV, consola e impresora. Sin tocar código compartido.»

## Decisiones

**D109 — Identidad y orden.** Las casas nuevas son los niveles 21 y 22, de la categoría `project` y dificultad `medium`, detrás de las casas 18–20:
- 21: `la-casa-de-los-abuelos`, «La casa de los abuelos» / "Grandparents' house".
- 22: `el-piso-compartido`, «El piso compartido grande» / "The big shared flat".

El filtro pasa a «Proyectos (5)» y el total, a 22 niveles.

**D110 — Se construyen como las casas 18–20.** Cada casa lleva todo lo que lleva la casa 19 (mapa de `odd/tasks/mas-proyectos.md`, L4):
- En `src/domain/levels.ts`: su id en `LEVEL_IDS`, sus posiciones en `AT` con los comentarios de distancias y paredes, su constante `*_WALLS`, su constructor, el laboratorio de partida y el `Level` con `goals`, `designGoals` y `materialLimit`.
- Su plano en `src/ui/floorPlans.ts`. Las habitaciones son los espacios entre paredes, las puertas son huecos y cada equipo queda dentro de una habitación.
- Sus textos en `src/i18n/types.ts`, `es.ts` y `en.ts`: título, enunciado y «Qué vas a practicar».
- Todos los equipos de partida van fijos, con candado, como en las casas 18–20.

**D111 — La lección de la casa de los abuelos (S125).** Una casa alargada a lo ancho del lienzo, con al menos 14 paredes y el router en un extremo, donde entra la fibra.
- Al menos un equipo del extremo opuesto queda fuera de la WiFi **por las paredes**, y no por la distancia: sin paredes estaría cubierto. Un test lo demuestra.
- Solo se arregla con el repetidor bien colocado: `materialLimit` lleva `repeater: 1` y `switch: 0`.
- Al menos un equipo fijo cerca del router solo puede ir por cable (un ordenador) y otro va mejor por cable (Smart TV o consola), para la parte de «qué llevar por cable».
- Hay un test que demuestra que un repetidor mal colocado no basta: no se une al router o no cubre al equipo lejano.

**D112 — La lección del piso compartido grande (S125).** Muchas habitaciones (un salón y al menos tres cuartos) y muchos equipos: al menos 10, contando el router y sin pasar de `MAX_DEVICES`.
- En el salón hay más equipos que tienen que ir por cable que puertos libres en el router, así que hace falta un switch: `materialLimit` lleva `switch: 1`.
- Los cuartos se conectan por WiFi. Al menos un equipo de un cuarto solo llega por 2,4 GHz por las paredes que cruza (5 GHz no llega), y un test lo demuestra.
- No hace falta repetidor: `repeater: 0`, salvo que el diseño lo pida de verdad; si es así, se anota en el Log.

**D113 — Buen diseño y estrellas.** Cada casa lleva 2 o 3 `designGoals` de los tipos que ya existen, ligados a su lección. Por ejemplo, la Smart TV o la consola por cable (`wired-online`), o un equipo en la banda adecuada (`band-is`). Las tres estrellas se pueden conseguir, y un test lo demuestra con el reductor, igual que con la casa 19.

**D114 — Solo lo que ya existe (S126).** Se usan solo los tipos de equipo, los tipos de objetivo, el modelo de cobertura y los tipos de mueble que ya existen. Se permiten nombres de habitación nuevos (`room.*` en es y en), porque son claves que se añaden, no código compartido que cambia. No se toca `coverage.ts`, `labSchema.ts`, `FloorPlanLayer.tsx` ni `LabCanvas.tsx`.

**D115 — Pruebas por casa.** Cada casa se suma a los tests que ya recorren las casas:
- `houseLevels.test.ts`, `projectLevels.test.ts`, `stars.test.ts` y `curriculum.test.ts` (recuentos, tabla de dificultad y equipos fuera de cobertura).
- `levelSolvability.test.ts`: la resuelve con el reductor y demuestra las tres estrellas.
- `levelsDialog.test.tsx`: títulos, recuentos y «Proyectos (5)».
- `floorPlan.test.tsx`: el plano y que ningún equipo ni pared se salga de su habitación.
- Si hace falta, `projectStars.test.tsx`.

Cada lección de D111 y D112 tiene su test propio. El README (sección «Proyectos») describe las cinco casas.

**D116 — Ruta.**
- T1 y T2 los hacen dos workers en paralelo, cada uno en su worktree, porque cada casa es una unidad independiente de unas 300 líneas.
- En su worktree, cada casa es el nivel 21 y el total es 21. Al integrar, el padre deja la del piso compartido como 22 y resuelve los recuentos y listas compartidos (T3).
- T4 es la comprobación en el navegador, inline.

## Tasks

| ID | Specs | Ruta | Commit |
| --- | --- | --- | --- |
| T1 — La casa de los abuelos (nivel 21) con plano, textos, tests y README | S123, S125, S126, D109–D111, D113–D115 | worker (worktree) | — |
| T2 — El piso compartido grande (nivel 22) con plano, textos, tests y README | S123, S125, S126, D109, D110, D112–D115 | worker (worktree) | — |
| T3 — Integrar T1 y T2: orden 22, recuentos, «Proyectos (5)», README y suite completa | S124, D109, D116 | inline | — |
| T4 — Comprobación en el navegador (ego-browser) | S123–S126 | inline | — |

## Log

**L1 — Petición original del usuario.** «Cierra el servidor y vamos con lo siguiente». Lo siguiente era «Más proyectos (tercer PR de S110)».

**L2 — Respuestas a las preguntas de diseño.**
- Cuántas: «2 casas (Recomendado)».
- Temas: «El estudio pequeño (fácil), La casa de los abuelos (medio), El piso compartido grande (medio)».
- Equipos: «Solo los que ya hay (Recomendado)».

**L3 — Aclaración: 2 casas, pero se marcaron 3 temas.** Respuesta: «Abuelos + piso compartido». Descripción: «Las dos medias; el estudio queda para después.»

**L4 — Mapa de la anatomía de una casa (explorador, sobre la casa 19).**
- `levels.ts`: `LEVEL_IDS` 86-116, la forma de `Level` 126-171, `AT` 375-460, `FAMILY_WALLS` 496-521, el constructor `familyHouse` 838-856 y el nivel en 1176-1201.
- `floorPlans.ts`: la casa 19 en 103-141.
- i18n: `types.ts` 342-368, `es.ts` 385-433 y `en.ts` 374-419.
- Cobertura: 2,4 GHz llega a 450 y 5 GHz a 270, con una pérdida por pared de 0,2 y 0,35. Los repetidores no se encadenan.
- Lienzo de 1240×800, equipos de 88, el nodo de Internet en (1090, 40), `MAX_DEVICES` 20 y `MAX_WALLS` 64.
- Tests afectados: los de D115, más `curriculum.test.ts:88-94` (`toHaveLength(20)`) y `projectLevels.test.ts` (`slice(-3)`).
