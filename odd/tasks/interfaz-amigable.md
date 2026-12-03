# Net-Lab — Interfaz amigable para alumnado sin conocimientos de redes

Especificación v0.1, sobre `main` en `89ddc0f`. Revisión de la interfaz tras cambiar de orquestador: el objetivo sigue siendo un laboratorio didáctico para ESO y Bachillerato.
Estado: los cuatro bloques están aprobados por el usuario (L3). La implementación espera a que el usuario elija una dirección de diseño (L4, T1).

## Specs

**S86 — Bloque 1 «Que no asuste: vocabulario y panel».** Tal como lo eligió el usuario: «Unificar portátil/ordenador/móvil; '?' junto a MAC, IP, DHCP… que abre su analogía; panel con lo esencial arriba y lo avanzado plegado.»

**S87 — Bloque 2 «Que no confunda: estados y mensajes».** Tal como lo eligió el usuario: «Icono WiFi rojo engañoso, 'laboratorio vacío' con Internet, aviso rojo del router, un solo control de WiFi, errores junto a su botón, botones de cable más claros.»

**S88 — Bloque 3 «Que guíe: bienvenida y Desafíos».** Tal como lo eligió el usuario: «Bienvenida que lleve al nivel 1, estado vacío que diga qué hacer primero, Desafíos destacado y qué se aprende en cada nivel.»

**S89 — Bloque 4 «Legible en 1366×768 y proyector».** Tal como lo eligió el usuario: «Textos y puertos más grandes en el lienzo, objetivos con palabra además de color, títulos de sección más legibles.»

**S90 — Plataforma de aula.** «Mis alumnos usan PCs en el aula» y «Son portátiles de 15 pulgadas en llo que trabajan»: el objetivo son portátiles de 15″ con teclado y touchpad. El área útil de referencia está entre unos 1366×620 px (pantalla de 1366×768 con el navegador) y unos 1536×730 px (Full HD con escalado del 125 %). Las acciones principales no pueden depender de arrastrar, y los objetivos de clic tienen que ser grandes. Las pantallas táctiles quedan fuera de este tramo.

**S91 — Propuesta de diseño.** «Además dame una propuesta de diseño de la interfaz con design»: direcciones en `design/interfaz-aula/`, antes de implementar.

## Decisiones

**D44 — Los nombres por defecto dependen del idioma en el momento de crear el dispositivo (sustituye a D25 de `odd/tasks/i18n.md`).** Lo eligió el usuario (L8).
- En español nacen como `Router`, `Switch-N`, `Portátil-N`, `Ordenador-N` y `Móvil-N`.
- En inglés siguen como hasta ahora: `Router`, `Switch-N`, `Laptop-N`, `PC-N` y `Smartphone-N`.
- El idioma activo decide el nombre cuando se añade desde la paleta, cuando se carga el ejemplo y cuando se construye el laboratorio de un nivel.
- Un dispositivo que ya existe nunca se renombra: ni al cambiar de idioma ni en laboratorios o casos guardados.
- La numeración sigue siendo creciente y sin duplicados, también si hay nombres de los dos idiomas en el mismo laboratorio.
- Los objetivos de nivel siguen funcionando, porque señalan dispositivos por id y no por nombre. Si alguno usa el nombre, se adapta.

**D45 — Paleta del artboard 05.**
- Título de la paleta: «Añadir».
- Etiquetas: `Router`, `Switch`, `Portátil`, `Ordenador` y `Móvil`, en español de España. En inglés se quedan `Router`, `Switch`, `Laptop`, `PC` y `Smartphone`.
- Bajo cada etiqueta, una línea que dice para qué sirve: Switch «Más enchufes de cable», Portátil «Cable o WiFi», Ordenador «Solo por cable», Móvil «Solo por WiFi». Con el router ya puesto, su botón deshabilitado dice «Ya hay uno», y desaparece la nota roja «Ya hay un router en el laboratorio.» de la paleta, lo que cubre ese punto de S87.
- Todo esto tiene su versión en inglés.

**D46 — Glosario «?» en el panel.**
- Junto a los términos con analogía en `src/ui/analogies.ts` (IP, MAC, DHCP, puerta de enlace, WiFi y cable frente a WiFi) aparece un botón «?».
- El botón despliega justo debajo la explicación y la analogía que ya existen, y se vuelve a pulsar para plegarlas.
- Tiene `aria-expanded` y un nombre accesible «¿Qué es {término}?». Solo hay una explicación abierta a la vez.
- La sección «Conceptos» del final pasa a un `<details>` plegado «Todos los conceptos». El diccionario de «Más opciones» es de T4.

**D47 — Orden del panel de un cliente (artboard 05).**
1. Tipo, con su icono, y nombre editable.
2. El estado «Con/Sin salida a Internet».
3. El diagnóstico o la pregunta.
4. Las conexiones. Su rediseño es de T3.
5. «Su dirección en la red», siempre visible: IP y puerta de enlace con su «?», y el modo Automática (DHCP)/Manual con los campos de la IP manual, que los niveles piden.
6. Un `<details>` plegado «Detalles técnicos» con la MAC, los puertos y la lista de cables.
7. Un `<details>` plegado «Enviar un paquete de prueba».
8. «Eliminar dispositivo».
9. «Todos los conceptos», plegado.

El router mantiene visible su configuración (IP LAN y rango DHCP, con «?» en DHCP), porque es lo que piden los niveles 9 y 10. La MAC y los puertos del router van a «Detalles técnicos».

**D48 — El icono de WiFi del lienzo no alarma sin motivo (S87).**
- Un equipo unido a la WiFi lleva el icono en verde («WiFi conectado»).
- Con la radio encendida pero sin unirse, el icono sale en gris neutro («WiFi sin conectar»), nunca en rojo.
- Con la radio apagada no se dibuja ningún icono. Sus nombres accesibles se mantienen.
- El rojo queda solo para «Sin salida a Internet»: un equipo que navega por cable nunca muestra nada rojo.

**D49 — Estado vacío honesto (S87, S88).**
- Mientras el laboratorio solo tiene el nodo Internet, el lienzo deja de decir «El laboratorio está vacío.».
- En su lugar dice «Solo está Internet: monta tu red.» y, debajo, «Pulsa «Router» en «Añadir» para empezar; después añade un portátil y conéctalo.».
- No nombra el arrastre como único camino. Lleva su versión en inglés.

**D50 — Un solo control de WiFi en los clientes (S87).**
- Desaparecen la casilla «WiFi» y el botón separado «Conectar a la WiFi» del cliente.
- En «¿Cómo se conecta?» hay una sola acción:
  - Sin unirse: «Conectar por WiFi». Enciende la radio si estaba apagada y se une a la red del router, en un solo paso del historial.
  - Ya unido: «Desconectar de la WiFi». Solo deja la red; la radio queda encendida.
- Si no hay router o el router tiene la WiFi apagada, el botón explica el motivo en el mismo sitio (D51).
- El interruptor de la WiFi del **router** se queda tal cual.
- El cable conserva su interruptor, rotulado «Cable activado», junto a la opción de cable: es un fallo plantado de los niveles y la pista del quiz lo nombra.

**D51 — Los errores aparecen junto al botón que los provoca (S87).**
- Un fallo del dominio causado por una acción del panel se muestra dentro del panel, en la sección de esa acción, con `role="status"`. Un ejemplo es un puerto ocupado o «Todavía no hay ningún router en el laboratorio.».
- El aviso superior queda solo para las acciones del lienzo, de la barra y de los diálogos.
- Los textos de los errores no cambian.

**D52 — Cablear con clics (S87, S90; artboard 05).**
- Al elegir «Con cable» aparece «¿A qué equipo lo enchufas?», con un botón por cada equipo que tenga un puerto libre compatible. Cada botón dice el nombre y «N enchufes libres».
- Pulsar el botón conecta al primer puerto libre compatible de ese equipo.
- Si el equipo ya está cableado, se muestra «Enchufado a {equipo} · {puerto}» con «Desenchufar».
- El router ofrece así «Internet» para el WAN.
- La elección de un puerto concreto, que son los botones de puerto de hoy, pasa a «Detalles técnicos».
- El móvil sigue diciendo que no admite cable.
- Todo lleva su versión en inglés.

**D53 — Las secciones plegadas se reinician con cada equipo (revisión R2-002/R3-002).** Al seleccionar otro equipo, «Detalles técnicos», «Enviar un paquete de prueba» y «Todos los conceptos» vuelven a estar plegados.

**D54 — Comentario fiel en `levels.ts` (revisión R2-001).** El comentario ya no afirma que los objetivos no dependen de los nombres: dice cómo se resuelven de verdad.

**D55 — Bienvenida de la primera visita (S88; artboard 04).**
- Un `<dialog>` nativo se abre solo la primera vez. Se recuerda en `localStorage` con `net-lab:bienvenida:v1`; si la lectura falla, se muestra igual.
- Nunca se abre si la app arranca con un enlace de caso `#c=`.
- Textos, como en el artboard:
  - Título: «Te damos la bienvenida a Net-Lab».
  - Entradilla: «Aquí montas una red como la de tu casa o tu instituto y descubres por qué un equipo llega —o no— a Internet.»
  - Tres pasos: «1. Coloca equipos» / «Un router, portátiles, ordenadores y móviles.»; «2. Conéctalos» / «Con cable o por WiFi, como en la vida real.»; «3. Llega a Internet» / «Si algo falla, te preguntamos por qué crees que es.».
  - Una franja: «Primer desafío: Enchufa el portátil», con la insignia «Fácil».
  - Una nota: «Solo aparece la primera vez. Puedes volver a verla desde «Más opciones › Cómo funciona».».
- Botones:
  - «Empezar el nivel 1», con el foco inicial: entra al nivel 1 sin confirmación si el laboratorio está vacío o es el ejemplo, y con la confirmación de siempre si no.
  - «Ver todos los desafíos»: abre el selector.
  - «Prefiero montar mi red libremente»: cierra el diálogo.
- Escape también cierra. Cualquier forma de cerrar marca la bienvenida como vista.
- Todo lleva su versión en inglés.

**D56 — Barra superior del artboard 05 (S88).**
- «Desafíos» pasa a ser el botón principal, relleno con `--accent`. Siguen «Deshacer» y «Rehacer», y el selector de idioma se queda como está.
- El resto pasa a un botón «Más opciones», con `aria-haspopup="menu"`, que abre un menú accesible por teclado: Enter o Espacio lo abren, las flechas recorren las opciones, Escape lo cierra y el foco vuelve al botón.
- Opciones del menú: «Diccionario de redes», «Cómo funciona», «Cargar ejemplo», «Vaciar laboratorio», «Abrir caso» y «Compartir caso».
- Las acciones y sus confirmaciones no cambian, solo su sitio.

**D57 — Diccionario de redes (S86, S88).**
- Un diálogo con todas las analogías de `analogies.ts`, una por `<details>` plegado, en el idioma activo.
- Se abre desde «Más opciones».

**D58 — Franja del nivel y tarjetas de Desafíos (S88, S89; artboard 05).**
- Los objetivos del `GoalsPanel` se muestran como pasos numerados con su palabra visible: «Conseguido», «Estás aquí» para el primer pendiente y «Pendiente» para el resto. No basta con el color ni con un `aria-label`.
- Cada nivel gana una línea «Qué vas a practicar: …» en español y en inglés. El worker la redacta a partir de la consigna y los objetivos del nivel, y el usuario puede retocarla.
- Esa línea aparece en la franja del nivel y en la tarjeta del nivel dentro del selector de Desafíos.

**D59 — Lienzo legible y enchufes fáciles de acertar (S89, S90; artboard 05).**
- El `viewBox` 1240×800 y la geometría de las posiciones no cambian: hay laboratorios y casos guardados que dependen de ellas.
- Lo que crece, en unidades del `viewBox`, para que a unos 800 px de ancho (escala de unos 0,65) se lea a 14 px o más:
  - Nombres e IP bajo cada equipo: 22 unidades o más.
  - Etiquetas de los puertos: 16 unidades o más.
  - Círculo visible del puerto: radio 8, enmendado en L17 (antes «11 o más»). Dos enchufes vecinos nunca se solapan.
  - Zona de acierto invisible del puerto: radio 20 o más.
- Al pasar el puntero o enfocar un puerto, se resalta con un anillo de `--accent` y una etiqueta flotante: «LAN 3 · libre» u «Ocupado por {equipo}», con su versión en inglés.
- El arrastre entre puertos sigue funcionando.

**D60 — Estado del equipo en el lienzo, con palabras (S87, S89; artboard 05).**
- Bajo cada cliente y bajo el router aparece una etiqueta «✓ Navega» (verde) o «✕ Sin Internet» (rojo). El símbolo y la palabra siempre van juntos.
- El nodo Internet no lleva etiqueta.
- El nombre accesible del equipo incluye el estado.
- Todo lleva su versión en inglés.

**D61 — Textos del panel y de la paleta legibles (S89).**
- Los títulos de sección dejan las mayúsculas de 12 px: pasan a 1rem, peso 600, en minúscula normal.
- Las etiquetas de campo miden 0.875rem o más, y el texto de filas y objetivos 0.9375rem o más.
- Los botones del panel y de la barra tienen al menos 40 px de alto.

**D62 — Cabe en el aula (S90).**
- A 1366×620 no hay desplazamiento de página: solo se desplaza el panel. La barra superior va en una sola fila, sin desbordar en horizontal.
- A 1536×730 el lienzo aprovecha el espacio de más.
- Entre 1280 y 1366 px de ancho no hay desbordamiento horizontal.
- Se comprueba con reglas CSS y tests de estructura, porque jsdom no mide. La comprobación visual queda para el navegador del usuario.

## Tasks

| ID | Specs | Ruta | Commit |
| --- | --- | --- | --- |
| T1 — Propuesta de diseño: sincronizar el sistema de diseño y tres direcciones en `design/interfaz-aula/` | S91, S86–S90 | inline | 4422dc4 |
| T2 — Bloque 1: vocabulario unificado, glosario «?» y panel por niveles de detalle | S86, S90, D44–D47 | worker + inline | 7ecd004, d8216a7, b9f7f43 |
| T3 — Bloque 2: estados y mensajes que no confunden, y cableado por clics | S87, S90, D48–D54 | worker | 30a2f32 |
| T4 — Bloque 3: bienvenida, Desafíos destacado, «Más opciones», diccionario y franja del nivel | S88, S89, S90, D55–D58 | worker | 6ec8935 |
| T5 — Bloque 4: legible en 1366×620 y en el proyector, con enchufes grandes | S89, S90, D59–D62 | worker + inline | bf530e4 |

## Log

- **L1** — Petición original: «Quiero que me revises la interfaz de este proyecto porque he cambiado de orquestador, el objetivo es el mismo que sea un proyecto totalmente didáctico para alumnado de ESO y Bachillerato que todavía no tiene conocimiento sobre redes por lo que la interfaz debe de ser amigable para ellos y fácil de usar»
- **L2** — Revisión entregada (solo lectura): capturas a 1366 y 1024 px más una auditoría del código. Los hallazgos principales: el lienzo no se lee a 1024 px, la jerga aparece antes que las analogías, el panel muestra todo abierto, se mezclan Laptop/Smartphone con portátil/móvil, el icono de WiFi rojo aparece en un equipo que sí navega y falta un «por dónde empiezo».
- **L3** — El usuario: «Mis alumnos usan PCs en el aula». Elige los cuatro bloques (S86–S89).
- **L4** — El usuario: «Además dame una propuesta de diseño de la interfaz con design». El diseño va antes que la implementación.
- **L5** — Diseño entregado en `design/interfaz-aula/`, con el sistema sincronizado en `design/system.md` y `design/system.html` desde `src/styles.css`. Artboards a 1366×768: `01-ficha-amable.html` (misma estructura, panel rehecho), `02-mision-guiada.html` (columna de misión y pestañas), `03-lienzo-protagonista.html` (panel abajo y diccionario fijo) y `04-bienvenida.html` (común a las tres). Falta que el usuario elija una dirección; las otras quedan como alternativas.
- **L6** — Recomendación: la 01 como base, con los pasos de la 02 en la franja del nivel, el diccionario completo en «Más opciones» y la 04. Se propone un artboard 05 combinado antes de implementar. El usuario: «Son portátiles de 15 pulgadas en llo que trabajan». S90 se reescribe con el touchpad y el área útil real.
- **L7** — El usuario: «Si, haz el artboard». Se añade `design/interfaz-aula/05-combinada-portatil.html` (1366×620): la estructura de la 01, los pasos de la 02 en la franja del nivel, el cableado por clics («¿A qué equipo lo enchufas?», que usa el primer enchufe libre), enchufes de 22 px con resaltado y etiqueta al pasar el puntero, y equipos que reciben el foco. Pendiente: que el usuario lo apruebe para pasarlo a implementar.
- **L8** — El usuario: «Adelante». El artboard 05 es el elegido y las direcciones 01–03 quedan como alternativas. Rama `feat/interfaz-amigable`; T1 queda en `4422dc4`. Antes de T2 se le preguntó por el conflicto con D25. Respuesta: «Según el idioma al crearlos» → D44. D45–D47 concretan el bloque 1 a partir del artboard 05.
- **L9** — T2: el worker implementó D44–D47 con tests nuevos (`defaultNames` de dominio y de UI, `glossary`, `panelOrder`), pero se colgó dos veces en un bash, con la misma causa. Lo que faltaba se cerró inline: 40 pins viejos de nombres en `appLevels`, `quizPanel` y `undoRedo` actualizados a los nombres en español (los tests de `GoalsPanel` siguen en inglés porque montan el `startLab` del dominio, que se construye en inglés por defecto), el bloque «Enviar un paquete de prueba» abierto antes de elegir destino y un TS6133. Resultado: `typecheck` limpio, **588 tests en verde**, build OK. La comprobación en el navegador se hizo por el DOM, porque las capturas de ego-browser fallaron con `PageUnresponsiveError`: la paleta, el orden de los bloques y la explicación del «?» coinciden con D45–D47.
- **L10** — Verificación independiente de T2 (Risk: item 3). D44–D47, S86 y S90 cumplidos, sin pins debilitados. Encontró dos defectos causados por el cambio: (1) un bloqueante: `labComparison` solo reconocía el ejemplo en inglés, así que con el ejemplo en español volvía a pedir confirmación al entrar en un nivel o al importar (S55); (2) un cambio de comportamiento que nadie pidió: la numeración pasó de «el número libre más bajo» a «máximo + 1». Arreglo, con RED→GREEN primero: el ejemplo se reconoce en los dos idiomas, y la numeración vuelve a ser la del número libre más bajo, con la diferencia de que un número usado por la etiqueta del otro idioma (`DEFAULT_LABELS`) cuenta como ocupado. Ahora hay **598 tests en verde**.
- **L11** — Revisión nativa del tramo `4422dc4..d8216a7` (riesgo alto por el ítem 3, lentes risk, readability y reliability; sin `--request-context`, porque el documento excedía el presupuesto). Un hallazgo bloqueante, R3-001: el arrastre desde la paleta no pasaba los nombres del idioma. Se corrigió con RED→GREEN en `b9f7f43` (600 tests). Como el arreglo tocaba `LabCanvas.tsx`, la revisión pidió `recover`/`scope_changed`, que el usuario autorizó: nuevo linaje `review-d043437f847b8859`. Ese linaje falló dos veces por el proveedor (respuesta del revisor truncada por longitud y JSON incompleto del revisor de riesgo, admisión rechazada) y queda pendiente de decisión del usuario. Hallazgos no bloqueantes que siguen abiertos: R2-001, porque el comentario de `levels.ts` dice que los objetivos no dependen de nombres y `buildLevels` reconstruye nombres por defecto; R2-002/R3-002, porque los `<details>` del panel no se reinician al cambiar de equipo.
- **L12** — El usuario: «Seguimos con el bloque 2». La revisión nativa del bloque 1 queda para el final. D48–D54 concretan el bloque 2 a partir de S87, del artboard 05 y de los hallazgos no bloqueantes de la revisión.
- **L13** — T3 hecho por el worker (las reglas de comando con `CI=1 timeout` evitaron el cuelgue). D48–D54 cubiertos con 44 tests nuevos (RED: 33 de 44 fallos antes de implementar). El parent lo comprobó: **645 tests en verde**, `typecheck` y build OK. Decisiones del worker:
  - D51 vale para todas las acciones del panel.
  - `join-wifi` es atómico: si la unión falla, la radio no cambia.
  - El medio que aparece por defecto es el que el equipo ya usa.
  - La clave `panel.cable`, sin uso, se retiró.
  - `wifi-disabled` ya no se puede provocar desde el panel del cliente; su test entra por `#c=`.

  El color gris de la WiFi (D48) solo está fijado por la clase CSS, porque jsdom no pinta. Las capturas de ego-browser fallan en cualquier página, incluso en artboards estáticos: es un problema del navegador, no de la app.
- **L14** — Assess de T3 (`749eb74..30a2f32`): riesgo medio, sin revisión pendiente ni verificador. T3 queda cerrado. D55–D58 concretan el bloque 3 a partir de S88 y de los artboards 04 y 05; el estado vacío ya quedó resuelto en D49.
- **L15** — T4 hecho por el worker: 26 tests nuevos (RED 25 de 26). El parent lo comprobó: **671 tests en verde**, `typecheck` y build OK.
  - Decisiones del worker, pendientes de visto bueno del usuario: si en «Empezar el nivel 1» se rechaza la confirmación, la bienvenida sigue abierta; la clave `header.caseGroup` («Caso») se retiró porque el menú es plano; en el diccionario solo hay una entrada abierta a la vez.
  - Las pruebas que renderizan la app arrancan con la bienvenida ya vista (`startWithWelcomeSeen`).
  - Las diez líneas «Qué vas a practicar» las redactó el worker y quedan a revisión del usuario.
- **L16** — Assess de T4 (`30a2f32..6ec8935`): riesgo medio, sin revisión pendiente. T4 queda cerrado. D59–D62 concretan el bloque 4 a partir de S89, S90 y el artboard 05. Los objetivos con palabra ya quedaron resueltos en D58.
- **L17** — T5 hecho por el worker: 35 tests nuevos (18 en RED). Decisiones del worker:
  - Las etiquetas de los enchufes de abajo se dibujan dentro de la caja.
  - El equipo es `role="group"` con un nombre accesible que incluye su estado.
  - El acierto se resuelve por el enchufe más cercano dentro de 20 unidades.
  - El «?» mide 40 px.
  - Los diálogos tienen altura máxima con scroll.

  El worker avisó de que, con radio 11 y los enchufes del router a 17,6 unidades (posiciones fijas), los puntos se solapan. Era un defecto de mi D59, que pedía «11 o más» sin tener en cuenta la separación. Arreglo inline con RED→GREEN: un test de no-solape (fallaba con 17,6 < 22) y radio visible 8. La zona de acierto de 20 es la que facilita apuntar con el touchpad.

  Lo que no se puede verificar sin navegador:
  - Con la franja del nivel visible, a 1366×620 la escala vertical es de alrededor de 0,5, así que los nombres miden unos 11 px en pantalla, no 14.
  - Si no hay desplazamiento de página.

  Resultado: **707 tests**, `typecheck` y build OK.
- **L18** — Assess de T5 (`6ec8935..bf530e4`): riesgo medio, sin revisión pendiente. Los cuatro bloques están implementados. Quedan tres cosas: la comprobación visual en el navegador del usuario, su visto bueno a las líneas «Qué vas a practicar» y a las decisiones de L15, y la decisión sobre la revisión nativa pendiente del bloque 1.
