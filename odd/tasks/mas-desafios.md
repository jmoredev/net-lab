# Net-Lab — Seis desafíos nuevos y filtro por dificultad

Especificación v1.0, alineada con el código de `main` en `b6bda30` (PR #22 mergeado). Rama `feat/mas-desafios`.
Alcance: seis desafíos nuevos, del 12 al 17 (dos por dificultad), y un filtro por dificultad en el diálogo de Desafíos.
Estado: el usuario aprobó S100–S103 (L1–L3). D75–D81 son decisiones del orquestador.

## Specs

**S100 — Más desafíos.** «Otra funcionalidad nueva que quiero añadir es más desafíos y filtros dentro del menú de desafíos para filtrar por la dificultad.» Cantidad elegida: «6: dos de cada dificultad (Recomendado)». Descripción aceptada: «Quedan 17, repartidos 6 fáciles, 6 medios y 5 difíciles. Es asumible de revisar y de probar en clase.»

**S101 — Temas.** Temas elegidos: «WiFi: cobertura, bandas y repetidor», «Direcciones: DHCP, IP manual y duplicadas» y «Varios fallos a la vez».

**S102 — El filtro.** «Botones: Todos, Fácil, Medio, Difícil (Recomendado)». Descripción aceptada: «Se elige uno cada vez, con el color de cada dificultad. Es lo más claro para el alumnado.»

**S103 — La lista aprobada.** El usuario respondió «Me parece bien la lista» a esta propuesta:

1. **«La WiFi apagada»** (fácil). El portátil y el móvil estaban conectados por WiFi, pero el router tiene la WiFi apagada y ninguno navega. Se resuelve encendiéndola. Qué se practica: el interruptor WiFi del router, y que sin él no hay red inalámbrica aunque los equipos estén conectados.
2. **«Más rápido en 5 GHz»** (fácil). El portátil navega, pero por 2,4 GHz. Se resuelve acercándolo al router hasta que se conecte por 5 GHz, sin mover el router. Qué se practica: las dos bandas, y que la de 5 GHz es más rápida pero llega menos lejos. Implica un tipo de objetivo nuevo, «conectado por 5 GHz».
3. **«Dos con la misma IP»** (medio). Dos ordenadores tienen la misma IP puesta a mano y solo uno navega. Se resuelve pasando uno a automática o dándole una IP libre. Qué se practica: las IP duplicadas, y la diferencia entre la IP manual y la que da el DHCP.
4. **«El repetidor mal puesto»** (medio). Ya hay un repetidor, pero está fuera de la cobertura del router, así que no se une y el móvil sigue sin red. Se resuelve moviendo el repetidor; el router y el móvil se quedan en su sitio. Qué se practica: que el repetidor tiene que estar dentro de la cobertura del router.
5. **«Se acabaron las direcciones»** (difícil). El rango del DHCP solo tiene 2 direcciones para 4 equipos, y además uno tiene una IP manual de otra subred. Se resuelve ampliando el rango y corrigiendo esa IP. Qué se practica: el rango del DHCP, y las IP fuera de la subred (dos fallos a la vez).
6. **«La casa con tres averías»** (difícil). El router tiene la WiFi apagada, el móvil está demasiado lejos y un ordenador tiene mal puesta la puerta de enlace. Hay que encontrar y arreglar los tres fallos. Qué se practica: el diagnóstico paso a paso de varios fallos mezclados, uno de cada tema.

Los 17 desafíos quedan numerados del 1 al 17, sin cambiar el número de los que ya existen.

## Decisiones

**D75 — Ids y orden.** Los desafíos nuevos se añaden al final, en el orden de S103: 12 `la-wifi-apagada` (easy), 13 `mas-rapido-en-5ghz` (easy), 14 `dos-con-la-misma-ip` (medium), 15 `el-repetidor-mal-puesto` (medium), 16 `se-acabaron-las-direcciones` (hard), 17 `la-casa-con-tres-averias` (hard). El progreso guardado de los once que ya existen no cambia.

**D76 — La WiFi apagada, como funciona el dominio.** Apagar la WiFi del router desasocia a todos los clientes (`setWifiEnabled`, `lab.ts`), y encenderla no los vuelve a asociar. Por eso el desafío 12 empieza con la WiFi del router apagada y los dos equipos sin asociar, y se gana encendiéndola **y** volviendo a conectar cada equipo. El enunciado lo dice así, sin engañar: «…enciéndela y vuelve a conectar el portátil y el móvil».

**D77 — Objetivo nuevo `band-is`.** `{ kind: 'band-is'; deviceId; band: '5' | '2.4' }` se cumple cuando `wifiLinkFor(lab, device)` da esa banda y el equipo navega. Texto: «{name} navega por 5 GHz» / "{name} browses on 5 GHz". El desafío 13 lo combina con `stays-put` para el router.

**D78 — El desafío 15.** El router y el móvil van con `stays-put`; el repetidor no, porque moverlo es la solución. El repetidor empieza fuera de los 450 del router y el móvil, fuera del alcance del router pero dentro de los 450 de una posición válida del repetidor.

**D79 — El desafío 16.** El rango DHCP es de exactamente 2 direcciones para 4 clientes en automática… menos el que tiene la IP manual de otra subred. La combinación exacta la decide el worker para que haya dos fallos distintos visibles a la vez (`no-lease` en al menos un equipo e `ip-outside-subnet` en otro) y para que se gane con dos arreglos. Los objetivos: todos los ordenadores navegan.

**D80 — El desafío 17.** Tres fallos, uno por tema: la WiFi del router apagada, el móvil fuera de la cobertura (hace falta un repetidor; router y móvil con `stays-put`) y un PC con puerta de enlace mal puesta. Objetivos: el móvil navega, el PC navega, y el router y el móvil siguen en su sitio.

**D81 — El filtro.** Es un grupo de cuatro botones exclusivos encima de la lista: «Todos», «Fácil», «Medio», «Difícil» ("All", "Easy", "Medium", "Hard"). Cada uno lleva el color de su dificultad y su número de desafíos, por ejemplo «Fácil (6)». Es accesible: grupo con nombre y `aria-pressed` en el botón activo. Al abrir el diálogo empieza en «Todos» y no se guarda. Filtrar solo oculta tarjetas: la numeración, el progreso y «Siguiente nivel» no cambian.

## No objetivos

Más tipos de equipos. Editor de desafíos para el docente (propuesta 5). Filtros por tema o por superado.

## Tasks

| ID | Specs | Ruta | Commit |
| --- | --- | --- | --- |
| T1 — Desafíos 12–17, objetivo `band-is`, textos es/en, resolubilidad y currículo | S100, S101, S103, D75–D80 | worker | c3d3d8c |
| T2 — Filtro por dificultad en el diálogo de Desafíos y README | S102, D81 | worker | 5f11001 |

## Log

**L1 — Petición (usuario, verbatim).** «Otra funcionalidad nueva que quiero añadir es más desafíos y filtros dentro del menú de desafíos para filtrar por la dificultad.»

**L2 — Cuestionario (usuario).** Cantidad: «6: dos de cada dificultad (Recomendado)». Temas: «WiFi: cobertura, bandas y repetidor», «Direcciones: DHCP, IP manual y duplicadas» y «Varios fallos a la vez». Filtro: «Botones: Todos, Fácil, Medio, Difícil (Recomendado)». Base: «Espero a que mergees el #22».

**L3 — Aprobación (usuario, verbatim).** «Me parece bien la lista
Merge realizado»

**L4 — T1 hecha (c3d3d8c).** 840 tests, `tsc` limpio, build OK. Una desviación que hay que enseñarle al usuario: en el 14, S103 decía «solo uno navega», pero `ip-duplicate` marca a los **dos** equipos del choque, así que el enunciado dice «ninguno navega». El 16 empieza con PC-1 y PC-2 navegando: es el estado parcial de D79 (`no-lease` en PC-3 e `ip-outside-subnet` en el portátil). El 12 empieza con los dos equipos en `router-wifi-off` sin asociar (D76).

**L5 — T2 hecha (5f11001).** Filtro de cuatro botones exclusivos con su número de desafíos y los colores de dificultad; empieza en «Todos» cada vez y no se guarda. 854 tests, `tsc` limpio, build OK.

**L6 — Visto bueno (usuario, verbatim).** Probado en local; sobre las dos desviaciones (el 12 pide volver a conectar los equipos y el 14 dice «ninguno navega»): «Si, me sirven». Se hace push de `feat/mas-desafios` y PR contra `main`.
