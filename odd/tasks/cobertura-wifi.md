# Net-Lab — Cobertura WiFi en dos bandas, repetidor y ejemplos con una sola temática

Especificación v1.0, alineada con el código de `main` en `5c58e20`. Rama `feat/cobertura-wifi`.
Alcance: el WiFi deja de llegar a todas partes: cada emisor tiene dos círculos de cobertura (2,4 GHz y 5 GHz), nace el repetidor WiFi y todas las explicaciones «?» pasan a la temática de los paquetes de correos.
Estado: S92–S99 recogen lo que pidió el usuario (L1–L4). D63–D74 son decisiones del orquestador; las de texto (D72, D73) se le enseñan al usuario al terminar T1.

## Specs

**S92 — Cobertura sencilla con dos círculos.** «La cobertura sencilla me gusta, además de añadir dos círculos, uno para el 2,4 y otro para el 5GHz». Cada emisor dibuja en el lienzo un círculo para 2,4 GHz y otro para 5 GHz. Un equipo fuera de los dos no tiene WiFi.

**S93 — Las explicaciones de cada banda.** «añadir en las explicaciones que significa cada banda con ventajas y desventajas». Hay una entrada «?» para 2,4 GHz y otra para 5 GHz, y cada una dice qué es la banda, con sus ventajas y sus desventajas.

**S94 — El repetidor WiFi.** «Añadir también el repetidor Wifi». Es un equipo nuevo de la paleta.

**S95 — La banda la elige el equipo.** Respuesta del usuario: «Automática: 5 GHz si llega, si no 2,4 (Recomendado)». Descripción aceptada: «Como en casa. El panel muestra en qué banda quedó conectado y por qué.»

**S96 — Un solo interruptor.** Respuesta del usuario: «Un solo interruptor para las dos bandas (Recomendado)». Descripción aceptada: «Mantiene el «un solo control de WiFi» del bloque 2. Las bandas se explican, pero no se configuran.»

**S97 — El repetidor se une solo.** Respuesta del usuario: «Automático al colocarlo en cobertura (Recomendado)». Descripción aceptada: «Se une solo al router y repite las dos bandas con sus propios círculos. El panel dice a qué banda se enganchó.»

**S98 — Alcance que cabe en el plano (reescrita por L8 y L9).** «Los rangos del wifi son tan grandes que se salen del propio plano de trabajo, aunque quizás sea "menos real" habría que hacerlos más pequeños no crees?». Respuesta del usuario: «2,4 GHz = 450 y 5 GHz = 270 (Recomendado)». Descripción aceptada: «Los círculos caben casi enteros en el lienzo y el repetidor se necesita al alejar equipos. Hay que recolocar el portátil de los niveles 1, 3, 5, 6, 8 y 9, el móvil de los niveles 6 y 8, y el portátil y el móvil del ejemplo.» Antes S98 era «Cubre la zona donde se colocan equipos» (L3).

**S99 — Una sola temática en los ejemplos «?».** «Sería posible además que todos los ejemplos que añades con las "?" tuvieran la misma temática? Así será más fácil para el alumnado entender las diferencias. Es decir, si la temática es: una casa, que luego para el DHCP no se pase a hablar de un hotel. Yo en clase he utilizado la temática de "Paquetes de correos" con sus oficinas centrales, internacionales, locales, etc. Ak final la información de red  también en envía como paquetes». Cada analogía, de las que ya hay y de las nuevas, en español y en inglés, usa la temática de correos.

## Decisiones

**D63 — Radios (reescrita por L9).** Se miden en unidades del viewBox desde el centro del emisor hasta el centro del equipo: **2,4 GHz = 450** y **5 GHz = 270**. Los clientes WiFi del ejemplo y de los diez niveles que quedaban a más de 450 del router se acercan hasta quedar dentro, sin cambiar qué se resuelve ni cómo; el nivel 11 acerca el móvil para que la distancia entre router y móvil quede entre 450 y 900 y un solo repetidor lo alcance. Antes eran 700 y 420. Los radios son constantes del dominio: no se guardan, no se configuran y no viajan en los casos.

**D64 — Asociarse sigue siendo una acción.** «Conectar a la WiFi» (`join-wifi`/`associate-wifi`) sigue existiendo, y el nivel 3 «WiFi sin enganchar» sigue teniendo sentido. La cobertura y la banda son **derivadas**: nunca se guardan. Conectar un equipo que está fuera de cobertura falla con el error nuevo `out-of-coverage` junto al botón (D51). Un equipo ya asociado que se arrastra fuera de cobertura conserva `wifiAssociated` (la red recordada), pero no navega y su diagnóstico dice `out-of-coverage`; al volver a la zona cubierta navega solo.

**D65 — La banda.** Un cliente se engancha al emisor que le dé 5 GHz; si ninguno se la da, al que le dé 2,4 GHz. Si hay empate en la misma banda, gana el router y después el emisor más cercano. El panel del cliente dice la banda y el emisor: «Conectado por 5 GHz al Router».

**D66 — Diagnóstico nuevo `out-of-coverage`.** El texto es «Este dispositivo está fuera de la cobertura WiFi.». Va justo después de `router-wifi-off` y antes de `dead-end-cable`, y solo aplica a un cliente con la WiFi activada, sin salida por cable, con la WiFi del router encendida y fuera de todos los círculos. En modo libre es **directo**, porque los círculos ya lo enseñan; en los niveles se pregunta, como los otros once (D41). Lleva distractores y pista en los dos idiomas.

**D67 — El repetidor.** Es el tipo nuevo `repeater` («Repetidor WiFi» / «WiFi repeater»; nombres por defecto «Repetidor-1» / «Repeater-1»). No tiene puertos ni dirección IP (`addressable: false`) y no hace DHCP: las IP las sigue dando el router. Se une solo al router si su centro está dentro de algún círculo del router y la WiFi del router está encendida; su enlace usa la misma regla de banda de D65. Unido al router, emite los dos círculos con los mismos radios. **No se encadena**: un repetidor solo se une al router, nunca a otro repetidor. Su panel dice «Unido al Router por 5 GHz», o por 2,4 GHz, o «Fuera de la cobertura del router».

**D68 — El paquete pasa por el repetidor.** Cuando un cliente está servido por un repetidor, la animación del paquete recorre cliente → repetidor → router, con los trazos discontinuos de la WiFi.

**D69 — Los círculos en el lienzo.** Se dibujan siempre, detrás de los equipos y sin capturar el puntero, para el router y para cada repetidor unido: dos círculos suaves, cada uno con su rótulo («2,4 GHz», «5 GHz»). Con la WiFi del router apagada no se dibuja ninguno. Un repetidor sin unir no dibuja nada.

**D70 — Casos y guardado.** El tipo `repeater` entra en el esquema del guardado y en el payload de los casos como un valor más del tipo de equipo; es un añadido. Una versión anterior de la app rechazaría un caso con repetidor, y es aceptable porque el aula usa una sola versión desplegada. El payload no gana campos.

**D71 — Desafío nuevo, al final.** Se añade el nivel 11 «El móvil del fondo», de dificultad naranja: el router está en un extremo y el móvil en el otro, fuera de cobertura, y se gana colocando un repetidor. Los diez niveles existentes conservan su número.

**D72 — La temática de correos (S99).** Las analogías usan este mapa, siempre el mismo:

| Concepto | En la temática de correos |
| --- | --- |
| Paquete de datos | Un paquete de correos |
| Internet | La red de oficinas centrales e internacionales que se pasan paquetes entre ciudades y países |
| Router | La oficina de correos local del barrio |
| Switch | Un cartero del barrio que lleva paquetes de casa en casa sin pasar por la oficina |
| Dirección IP | La dirección escrita en el paquete; cambia si te mudas |
| Dirección MAC | El DNI del destinatario: no cambia aunque se mude |
| Puerta de enlace | La dirección de tu oficina local, donde se deja todo lo que va fuera del barrio |
| Subred /24 | El código postal del barrio |
| DHCP | La oficina te asigna un número de buzón libre al llegar y lo apunta |
| IP manual | Pintar tú mismo el número en tu buzón |
| WiFi | Los mensajeros que salen de la oficina a repartir, sin camino propio y solo hasta cierta distancia |
| Cable frente a WiFi | Una cinta transportadora propia hasta la oficina, frente a compartir los mensajeros con todo el barrio |
| Puerto WAN | El muelle de carga por el que salen los camiones hacia la central |
| Puertos LAN | Las ventanillas de la oficina para el barrio |
| NAT | La oficina reenvía los paquetes con su propio remite y, con su registro, sabe a qué casa devolver la respuesta |
| 2,4 GHz | Mensajeros en bicicleta: llegan más lejos y pasan mejor entre edificios, pero van más despacio y comparten calle con mucho tráfico |
| 5 GHz | Mensajeros en moto: más rápidos y con la calle más libre, pero con menos autonomía y peor paso entre edificios |
| Cobertura | La zona de reparto de la oficina |
| Repetidor WiFi | Un punto de recogida a medio camino que recibe los paquetes de la oficina y los reparte más lejos; no asigna buzones, eso sigue siendo cosa de la oficina |

Esto sustituye a las imágenes del portero, el hotel, la radio y la tubería, y por tanto a la tabla «Analogías» de `odd/tasks/net-lab.md` que D15 copiaba literal. D15 sigue en pie en lo demás: primero el término técnico, después la imagen cotidiana.

**D73 — Ventajas y desventajas.** `Analogy` gana los campos opcionales `pros?: string[]` y `cons?: string[]`. Las cuatro entradas nuevas (`band24`, `band5`, `coverage`, `repeater`) los usan cuando aportan algo, y las de banda los llevan siempre. El diccionario y la ayuda «?» los muestran como dos listas con los rótulos «Ventajas» y «Desventajas».

**D74 — Orden del diccionario.** Las entradas nuevas van detrás de `wifi`, en este orden: `band24`, `band5`, `coverage`, `repeater`.

## No objetivos de este tramo

El punto de acceso por cable. El PLC. Repetidores encadenados. Paredes y obstáculos. Velocidad real o ancho de banda. Interruptores por banda. Segundo router o segunda subred (propuesta 6).

## Tasks

| ID | Specs | Ruta | Commit |
| --- | --- | --- | --- |
| T1 — Analogías con la temática de correos (14 actuales + 4 nuevas, es/en), `pros`/`cons` en el tipo, mostrados en el diccionario y en la «?» | S93, S99, D72–D74 | worker | 5c2d3e6 |
| T2 — Cobertura y bandas en el dominio: radios, banda derivada, `connectWifi` que falla fuera de cobertura, diagnóstico `out-of-coverage` con catálogo y quiz | S92, S95, S96, S98, D63–D66 | worker | 4f2afe6 |
| T3 — Repetidor WiFi: tipo nuevo en todos los sitios que dependen del tipo, unión automática, clientes servidos por él, camino del paquete, guardado y casos | S94, S97, D67, D68, D70 | worker | 6cc358d |
| T4 — Lienzo y panel: dos círculos por emisor con rótulos, banda y emisor en el panel del cliente y del repetidor | S92, S95, S97, D65, D67, D69 | worker | ca3be8c |
| T6 — Radios de 450/270 (L9): constantes, recolocar los clientes del ejemplo y de los niveles que queden fuera, acercar el móvil del nivel 11, tests y README | S98, D63, D71 | worker + inline | cd1840d, 74589b3 |
| T5 — Nivel 11 «El móvil del fondo», resolubilidad, README y suite completa | S94, S98, D71 | worker | 6427190 |

## Log

**L1 — Origen (usuario, verbatim).** «Vale, los alumnos me han dicho hoy que qué pasa con los puntos de acceso (lo típicos que van al enchufe para amplificar la wifi) tendría sentido meterlos?»

**L2 — Petición (usuario, verbatim).** «La cobertura sencilla me gusta, además de añadir dos círculos, uno para el 2,4 y otro para el 5GHz y añadir en las explicaciones que significa cada banda con ventajas y desventajas
Añadir también el repetidor Wifi»

**L3 — Decisiones del usuario (cuestionario).** Banda: «Automática: 5 GHz si llega, si no 2,4 (Recomendado)». Router: «Un solo interruptor para las dos bandas (Recomendado)». Repetidor: «Automático al colocarlo en cobertura (Recomendado)». Alcance: «Cubre la zona donde se colocan equipos (Recomendado)».

**L4 — Temática (usuario, verbatim).** «Sería posible además que todos los ejemplos que añades con las "?" tuvieran la misma temática? Así será más fácil para el alumnado entender las diferencias. Es decir, si la temática es: una casa, que luego para el DHCP no se pase a hablar de un hotel. Yo en clase he utilizado la temática de "Paquetes de correos" con sus oficinas centrales, internacionales, locales, etc. Ak final la información de red  también en envía como paquetes»

**L5 — Mapa del código (explorador, 2026-12-03).** El modelo WiFi es binario y guardado (`types.ts:11-25`, `lab.ts:222-251`); el diagnóstico se decide por la cadena de `if` de `clientStatus` (`diagnostics.ts:160-243`). Los sitios que dependen del tipo de equipo son `CAPABILITIES`, `DEFAULT_LABELS`, `DEFAULT_DEVICE_NAMES`, `KIND_KEY`, `DEVICE_NAMES`, `DeviceGlyph.DRAWINGS`, `placementsOf`, `PALETTE_KINDS`/`PALETTE_ABOUT`, la rama `addressable` de `DevicePanel`, `UserKind`/`isUserKind` de `case.ts` y `isDeviceKind` de `labSchema.ts`. Las analogías están en `src/ui/analogies.ts` y las muestran `DictionaryDialog.tsx` y la «?» de `DevicePanel.tsx:241-248`. Los círculos van entre las capas de `LabCanvas.tsx:418` y `:443`. La distancia máxima de un cliente WiFi al router es 668,4 en el ejemplo y 568,5 en los niveles.

**L6 — T1–T3 hechas (5c2d3e6, 4f2afe6, 6cc358d).** API de cobertura en `src/domain/coverage.ts`: `wifiEmitters`, `bandOf`, `bestWifiLink`, `isCovered`, `wifiLinkFor`, `repeaterUplink` y `joinedRepeaters`. Decisiones del worker en T3: el repetidor nace con `wifiEnabled: true` y no usa `wifiAssociated`; `connectWifi` y `setWifiEnabled` sobre un repetidor no hacen nada, y está documentado en el código. Su estado se calcula como el de un switch: navega mientras está unido. Sin unir, sus motivos van en este orden: `wifi-disabled`, `not-connected`, `router-wifi-off`, `out-of-coverage`. Una comparación con la base dio un volcado idéntico para el ejemplo y los diez niveles (estado, concesiones DHCP, rutas y payload). Suite: 784 tests, `tsc` limpio.

**L7 — T4 y T5 hechas (ca3be8c, 6427190).** Los rótulos de los círculos van en el punto más alto de su círculo que queda dentro del lienzo, con letra de 18 unidades. El nivel 11 impide acercar los equipos con un objetivo `stays-put`, «Router y Móvil-1 siguen en su sitio», en vez de bloquearlos. Con un objetivo, el payload de los casos no gana campos y la regla se ve en pantalla. Posiciones: router en (140,200) y móvil en (1130,440), a 1018,7 unidades; un repetidor a mitad de camino queda a 509,3 de cada uno. Suite: 806 tests en 63 archivos, `tsc` limpio y build OK.

**L8 — Revisión en local (usuario, verbatim).** «Los rangos del wifi son tan grandes que se salen del propio plano de trabajo, aunque quizás sea "menos real" habría que hacerlos más pequeños no crees?»

**L9 — Decisión del usuario.** «2,4 GHz = 450 y 5 GHz = 270 (Recomendado)». Se reabren D63, S98 y la posición del nivel 11 (D71) con la tarea T6.

**L10 — T6 verificada y revisada (cd1840d, 74589b3).** Riesgo de ítem 3, porque mueve el ejemplo y las anclas de los niveles. El verificador independiente dio pass-with-notes, con 815 tests. La revisión nativa (riesgo y fiabilidad) encontró R3-001: reconocer como ejemplo el ejemplo viejo guardado escondía un laboratorio con el portátil inalámbrico y el móvil sin Internet. La corrección (74589b3) hace que `loadLab` abra ese laboratorio guardado exacto como el ejemplo actual de su idioma; un laboratorio editado se deja tal cual. Como la corrección tocó `src/ui/storage.ts`, el usuario autorizó recuperar la revisión (linaje sucesor `review-f35565f04f42a903`). Resultado: aprobada y reconocida. Avisos no bloqueantes: R1-001, una disposición idéntica a la vieja se reemplaza; y R3-001 del linaje nuevo, el test de cobertura del ejemplo no comprueba el portátil cableado. Suite: 816 tests, `tsc` limpio.

**L11 — Pedido del usuario (verbatim).** «Vale, arregla eso y añade al repetidor también el ejemplo que dices». «Eso» es el aviso R3-001 del linaje `review-f35565f04f42a903`: el test del ejemplo ahora comprueba los tres clientes, también el portátil cableado. El ejemplo es la desventaja nueva del repetidor en la «?»: si el repetidor recibe del router en 2,4 GHz, conectarse a él en 5 GHz no da más velocidad. En correos: los paquetes que llegan en bici no llegan antes porque se repartan en moto. Está en es y en, con su test.
