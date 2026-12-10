# Net-Lab — Paredes que restan alcance a la WiFi

Especificación v1.0, alineada con `main` en `f85b5d2` (#24, #25 y #26 mergeados vía #27). Rama `feat/paredes`.
Alcance: las paredes de los planos de los proyectos restan alcance a la WiFi, con una pérdida distinta por banda, y la cobertura se dibuja como la zona real, recortada por las paredes. Es el segundo de los tres PR de S110 (`odd/tasks/proyectos-estrellas.md`).
Estado: el usuario aprobó S119–S122 (L1–L2). D101–D108 son decisiones del orquestador.

## Specs

**S119 — La mejora.** Una de las mejoras elegidas en S110: «Paredes que restan alcance». Descripción aceptada entonces: «Lo que dejamos para más adelante (S106): colocar el repetidor se vuelve un problema real. Es el cambio más grande.»

**S120 — Cuánto restan.** «Distinto por banda (Recomendado)». Descripción aceptada: «Cada pared resta poco al 2,4 GHz y mucho al 5 GHz. Es lo real y enseña por qué el 2,4 llega más lejos dentro de casa.» Vista previa aceptada:

```
Sin paredes:   2,4 GHz 450 · 5 GHz 270
Cada pared:    2,4 GHz −20 % · 5 GHz −35 %
Dos paredes:   2,4 GHz ~290 · 5 GHz ~110
```

**S121 — Cómo se dibuja.** «La zona real, recortada por las paredes (Recomendado)». Descripción aceptada: «El círculo se deforma: llega menos detrás de cada pared. Se ve de un vistazo dónde hay WiFi; es la parte más trabajosa.»

**S122 — Dónde cuentan.** «Solo en los proyectos (Recomendado)». Descripción aceptada: «Los planos de las casas ya tienen paredes; los desafíos clásicos y el modo libre no cambian. Las casas 18–20 se recolocan para que sigan teniendo solución.»

## Decisiones

**D101 — Las paredes viajan con el laboratorio.** `Lab` gana un campo **opcional** `walls?: Wall[]`, con `Wall = { x1, y1, x2, y2 }`: un segmento en unidades del lienzo (1240×800).
- Así la cobertura, el diagnóstico, los objetivos, el panel y el lienzo las ven sin pasarlas a mano.
- Solo los `startLab` de los proyectos las traen (S122). Un laboratorio sin `walls` se comporta exactamente como hoy.
- El alumnado no puede crear, mover ni borrar paredes: no hay ninguna acción del reducer que las toque.
- Mover equipos, deshacer y rehacer las conservan tal cual.

**D102 — Formato guardado, compatible.**
- `labSchema` acepta `walls` ausente, o una lista (como mucho 64) de segmentos con coordenadas finitas dentro del lienzo y de longitud mayor que 0. Cualquier otra cosa se rechaza como hoy se rechaza un laboratorio inválido.
- El guardado local, la exportación y la importación de casos (`case.ts`) incluyen las paredes y respetan los límites de tamaño.
- Un laboratorio o un caso guardados antes de este cambio se siguen leyendo igual.

**D103 — El modelo (S120).** Para cada emisor (router o repetidor unido) y cada banda, el alcance en una dirección se calcula recorriendo las paredes que cruza el rayo desde el emisor, de la más cercana a la más lejana:
- Se empieza con `R = WIFI_RANGE[banda]`.
- Por cada pared a distancia `d < R`, `R = R × (1 − pérdida[banda])`.
- La pérdida es del **20 %** en 2,4 GHz y del **35 %** en 5 GHz.
- Un punto a distancia `D` está cubierto si `D ≤ R`, contando solo las paredes que el segmento emisor–punto cruza antes de `D`.
- Así, dos paredes dejan 450 × 0,8² ≈ 288 en 2,4 GHz y 270 × 0,65² ≈ 114 en 5 GHz (la vista previa de S120).
- Cruzar una pared es cortar el segmento en su interior; tocar solo un extremo no cuenta, para que una puerta (un hueco entre dos segmentos) deje pasar la señal.
- Todo esto vale igual para el enlace del repetidor con el router.

**D104 — Una sola fuente de verdad.** Todas las funciones de `src/domain/coverage.ts` (`bandOf`, `isCovered`, `bestWifiLink`, `wifiLinkFor`, `repeaterUplink`, `joinedRepeaters`, `wifiEmitters`) aplican D103 con las paredes del laboratorio. Una función pura nueva, `reachAlong(emitter, angle, band, walls)`, da el alcance en una dirección para dibujar la zona, con la misma regla. Sin paredes, cada función da exactamente lo mismo que hoy.

**D105 — El dibujo (S121).**
- Con paredes, cada emisor dibuja por banda un **polígono** de unos 180 rayos (`reachAlong`) en lugar del círculo, con los mismos colores, rótulos y orden de capas.
- Sin paredes se dibuja el círculo de siempre.
- Las paredes del laboratorio se dibujan como líneas sólidas en la capa del plano, por encima de las habitaciones decorativas y por debajo de los cables.
- Las habitaciones y los muebles de `floorPlans.ts` siguen siendo decoración.

**D106 — Lo que ve el alumnado.**
- En el panel del equipo, la línea de la banda añade cuántas paredes atraviesa la señal: «Conectado por 2,4 GHz al Router, a través de 2 paredes» / "… through 2 walls". Con 1 pared, en singular; con 0, sin añadido.
- La «?» de cada banda menciona en sus ventajas y desventajas que el 2,4 GHz atraviesa mejor las paredes y que el 5 GHz pierde más.
- Fuera de cobertura sigue el diagnóstico `out-of-coverage`.

**D107 — Las casas 18–20 con paredes (S122).**
- Cada casa gana sus paredes: exteriores e interiores, con huecos de puerta, que coinciden con el plano dibujado.
- Equipos, routers y huecos se recolocan para que se cumplan otra vez las lecciones de S109, los objetivos de buen diseño de D93 y los límites de material, ahora con las paredes:
  - 18 se resuelve sin material, todos los clientes dentro de cobertura.
  - 19 necesita exactamente un repetidor para el dormitorio del fondo.
  - 20 necesita un switch y un repetidor.
- Cada casa tiene sus tests de resolubilidad y de 3 estrellas, y uno que demuestra que las paredes importan (por ejemplo, sin paredes un equipo estaría cubierto y con ellas no).

**D108 — README y ayuda.** El README explica las paredes y la regla por banda. El enunciado de las casas lo menciona cuando haga falta.

## No objetivos

Paredes en el modo libre o en los desafíos clásicos. Dibujar o editar paredes. Tipos de pared distintos. Intensidad de señal graduada (la cobertura sigue siendo sí o no). Plantas.

## Tasks

| ID | Specs | Ruta | Commit |
| --- | --- | --- | --- |
| T1 — Dominio: `walls` en el laboratorio, validación, guardado y casos, el modelo de D103 en toda la cobertura y `reachAlong` | S120, S122, D101–D104 | worker | c7f794f |
| T2 — Interfaz: paredes y zona recortada en el lienzo, «a través de N paredes» en el panel, la «?» de las bandas | S120, S121, D105, D106 | worker (worktree) | 20b2c47 |
| T3 — Las casas 18–20 con paredes, recolocadas y resolubles, README | S119, S122, D107, D108 | worker (worktree) | 0d42972 |
| T4 — Comprobación en navegador (ego-browser) | S119–S122 | inline | — |

## Log

**L1 — Arranque (usuario).** Tras mergear #24–#27: «Merge hecho». Antes había elegido el orden «Mergeas #24→#25→#26 y luego las paredes (Recomendado)».

**L2 — Cuestionario (usuario).** Paredes: «Distinto por banda (Recomendado)». Cobertura: «La zona real, recortada por las paredes (Recomendado)». Dónde: «Solo en los proyectos (Recomendado)». Ramas viejas: «Sí, locales y remotas (Recomendado)» (borradas, comprobando antes que todo estaba en `main`).

**L3 — T1 hecha (c7f794f).** 1067 tests, `tsc` y build OK.
- Verificador independiente (ítems 1 y 3): **pass con notas**.
  - Sin paredes, cero diferencias con la base: 120 laboratorios × 60 posiciones, y los 20 niveles con estados mutados.
  - Un laboratorio o un caso de antes se vuelven a escribir byte a byte iguales, y las paredes inválidas no cargan nada.
  - Nota: `reachAlong` es conservador. Con una pared justo pasado el alcance, dibuja menos de lo que cubre la comprobación por punto. Se corrige en T2 para que coincidan exactamente.
- Revisión nativa escalada (`review-f0ba0680eebb48a2`, riesgo, legibilidad y fiabilidad): **aprobada y reconocida**. Avisos que no bloquean, para T2:
  - R2-001 y R2-002: comentarios de `wallsCoverage.test.ts` con coordenadas equivocadas.
  - R2-003: `labComparison` compara las paredes sin normalizar su orden.

**L4 — T2 y T3 hechas en paralelo (worktrees) e integradas sin conflictos.**
- **T2 (20b2c47).**
  - `reachAlong` ahora es exacto: coincide con la comprobación por punto, comprobado con muestreo denso.
  - Polígono de 180 rayos por emisor y banda cuando hay paredes; las paredes se dibujan como líneas sólidas.
  - El panel dice «, a través de N paredes», y la «?» de las bandas da la pérdida por pared.
  - Avisos de T1 arreglados: R2-001 y R2-002 (comentarios) y R2-003 (`canonicalWalls`, sin depender del orden).
- **T3 (0d42972).** Casas con 10 a 16 paredes cada una, puertas como huecos, y planos rehechos como los espacios entre paredes. Las posiciones que prueban cada lección (distancia y paredes cruzadas):
  - 18: TV a 300 con 1 pared (2,4 GHz) y móvil a 252 con 2 paredes.
  - 19: el móvil, a 422, queda fuera **por la pared** del salón; el repetidor va en (500, 410).
  - 20: la impresora pasa de 5 GHz a 2,4 GHz por la pared de la oficina; el móvil del jardín está a 525; repetidor en (700, 430).
  - Cada casa tiene un test que demuestra que las paredes importan.

**L5 — Comprobación en navegador (T4, ego-browser, casa 19).** 1099 tests integrados.
- El nivel 1 no tiene paredes y dibuja círculos.
- La casa 19 dibuja 14 paredes y 2 polígonos de cobertura (uno por banda), sin círculos.
- Al unir la impresora, el panel dice «Conectado por 2,4 GHz al Router, a través de 1 pared».
- Las capturas de ego-browser fallaron tres veces, así que el aspecto lo revisa el usuario.

**L6 — Fallo del zoom que encontró el usuario.** «He visto un fallo y es que cuando quitas zoom, el fondo blanco del canvas se corta y hay se ven las señales wifi cortadas»
- Causa: al alejar el zoom, el lienzo queda más chico que su marco. El marco tenía el fondo gris de la página, y el SVG recortaba la cobertura que pasa del borde: en la casa 19, la de 2,4 GHz llega a y = −80.
- Arreglo (`src/styles.css`): el marco usa el blanco del lienzo y el SVG lleva `overflow: visible`, así que solo recorta el marco.
- Comprobado en el navegador (casa 19 al 60 %) y con los 1099 tests. El usuario lo vio y le gusta cómo queda.
