# Net-Lab

Simulador de red didáctico y liviano, al estilo Packet Tracer pero mucho más simple, para alumnado de 4.º de ESO y Bachillerato. Se monta un laboratorio en el navegador: router, switch, portátiles, sobremesas, móviles, repetidores WiFi, Smart TV, consolas e impresoras conectados por cable o WiFi, con direcciones IP y MAC visibles, un diagnóstico que explica por qué un equipo no llega a Internet y una animación del recorrido de un paquete.

Aplicación web estática (React + TypeScript + Vite), pensada para publicarse en GitHub Pages. Interfaz en español de España; código y tests en inglés.

El diagnóstico no se regala: al abrir un equipo que falla, el panel pregunta primero por qué crees que no llega a Internet, ofrece una pista si se pide y enseña la frase completa del problema real —con su IP, su puerto o el nombre del equipo— solo después de que arriesgues tu predicción, y sin guardar nada: el quiz vive en la memoria de la sesión y al recargar la página se vuelve a preguntar.

El lienzo se lee a 1366×620 y en proyector: cada equipo lleva su nombre y su IP, debajo la etiqueta «✓ Navega» o «✕ Sin Internet» —el símbolo y la palabra, nunca solo el color—, y cada enchufe se dibuja con su número y una zona de acierto amplia: al pasar el puntero o al llegar con el tabulador, el enchufe se rodea de azul y dice «LAN 3 · libre» u «Ocupado por Portátil-1». Los nombres se leen en unidades del lienzo (22) y las etiquetas de los enchufes en 16, así que siguen creciendo con la ventana sin mover ni un equipo ni un puerto de su sitio: los laboratorios y los casos guardados dependen de esa geometría. La barra superior va en una sola fila y la página no se desplaza: lo que se desplaza es el panel.

El lienzo se acerca y se aleja, y se recorre. En una esquina de la zona del lienzo hay un grupo con «−» (`Alejar`), el porcentaje del momento, «+» (`Acercar`), `Ajustar` (`Ajustar al espacio`) y el botón de la mano (`Mover el plano`): al 100 % una unidad del lienzo es un píxel de pantalla, los botones avanzan por los escalones 60, 75, 90, 100, 125, 150 y 200 % desde la escala en la que se esté —y se desactivan en los dos extremos—, y `Ajustar` mete el plano entero en el hueco disponible sin bajar nunca del 60 %, el tamaño mínimo en el que todavía se leen los nombres. Cuando el plano escalado no cabe, la zona se desplaza con sus propias barras, con la rueda del ratón y con el touchpad; con el ratón se recorre con la mano: mientras está activa, arrastrar en cualquier punto del plano —también sobre un equipo, un enchufe o un cable— solo desplaza, con el cursor en forma de mano abierta que se cierra al arrastrar, y no mueve equipos, no empieza cables y no cambia la selección. La mano se apaga al volver a pulsarla o con Escape, solo está disponible cuando hay algo que desplazar —si el plano deja de desbordar, por ejemplo con `Ajustar`, se apaga sola— y vuelve a apagarse al cargar otro laboratorio. Sin la mano todo funciona como siempre: arrastrar equipos, tirar cables desde un enchufe, conectar por clics y pulsar el fondo para deseleccionar, y arrastrar sobre el lienzo nunca selecciona texto. Arrastrar equipos, tirar cables, soltar desde la paleta y las etiquetas flotantes caen exactamente donde está el puntero con cualquier escala y cualquier desplazamiento, porque todas las conversiones pasan por una sola función. La escala no se guarda: vuelve a `Ajustar` al cargar otro laboratorio —un nivel, el ejemplo, un caso importado, uno vaciado—, no cambia al deshacer ni al rehacer, y al cambiar el tamaño de la ventana solo se vuelve a ajustar si se estaba en `Ajustar`.

El panel de un equipo pone delante lo que hace falta —el tipo, si llega a Internet, el diagnóstico, cómo se conecta y su dirección en la red— y deja plegado lo técnico: la MAC, los enchufes y los cables, el envío de un paquete de prueba y el diccionario de conceptos. Cada término con analogía (IP, MAC, DHCP, puerta de enlace, WiFi, las dos bandas, la cobertura, el repetidor) lleva un «?» que abre su explicación justo debajo, y las secciones plegadas se cierran al cambiar de equipo. Todas las analogías usan la misma temática, la de los paquetes de correos —la oficina del barrio, sus mensajeros, el código postal, el muelle de carga—, para que el alumnado compare siempre lo mismo, y las dos bandas dicen sus ventajas y sus desventajas como dos listas con esos rótulos.

Cablear no exige arrastrar: en «¿Cómo se conecta?» se elige «Con cable» y se pulsa el equipo de destino —con sus enchufes libres a la vista, o «Internet» para el WAN del router— y el cable entra por el primer enchufe libre; el mismo sitio dice a dónde va y permite desenchufarlo. El enchufe concreto se elige en «Detalles técnicos». El WiFi tiene un solo botón: «Conectar por WiFi», que enciende la radio si estaba apagada y se une a la red del router en un solo paso, y «Desconectar de la WiFi», que solo deja la red. El interruptor del WiFi es uno solo para las dos bandas: las bandas se explican, no se configuran. Los errores de esas acciones se leen junto al botón que los provoca, no en el aviso de arriba.

La WiFi llega hasta donde llega: cada emisor dibuja en el lienzo sus dos círculos, el de 2,4 GHz (450 unidades del lienzo) y el de 5 GHz (270), y un equipo fuera de los dos no tiene WiFi y no puede unirse —si se aleja uno ya unido, conserva la red recordada pero deja de navegar, y su diagnóstico lo dice—. Los dos círculos caben casi enteros en el lienzo, así que la cobertura se ve, y el repetidor hace falta en cuanto un equipo se aleja. En las casas de «Proyectos», además, las paredes recortan ese alcance (véase *Paredes*). La banda la elige el equipo solo, como en casa: 5 GHz si llega y, si no, 2,4 GHz; el panel del cliente dice en qué banda quedó y a qué emisor se enganchó. El repetidor WiFi se coloca desde la paleta, se une solo al router cuando su centro cae dentro de algún círculo y repite las dos bandas con sus propios círculos, así que el paquete de un cliente lejano pasa por él antes de llegar al router; no da direcciones: los buzones los sigue repartiendo el router.

La primera vez que se abre la aplicación aparece una bienvenida que explica qué es Net-Lab en tres pasos y ofrece el primer desafío; se recuerda en el navegador, no vuelve a salir y nunca se abre encima de un enlace de caso. La barra superior deja una sola acción principal, `Desafíos`, con `Deshacer` y `Rehacer` al lado y el resto —`Diccionario de redes`, `Cómo funciona`, `Cargar ejemplo`, `Vaciar laboratorio`, `Abrir caso` y `Compartir caso`— dentro de `Más opciones`, un menú que se abre con Enter o Espacio, se recorre con las flechas y se cierra con Escape. El diccionario reúne en un solo diálogo todas las analogías del panel, con la temática de correos y las ventajas y desventajas de cada banda, cada concepto plegado y en el idioma en pantalla. Los objetivos de cada nivel se leen como pasos numerados, con su palabra visible («Conseguido», «Estás aquí» en el primero que queda, «Pendiente» en el resto) y una línea de qué se practica en ese nivel, tanto en la franja como en su tarjeta. La franja es compacta y plegable, y usa todo el ancho de la ventana (véase *El panel del nivel*).

**Estado:** en construcción sobre una especificación cerrada. Dominio y UI funcionando, con 1389 tests en verde.

## Uso en el aula

```
pnpm install
pnpm dev        # laboratorio en http://localhost:5173
pnpm test       # 1389 tests: dominio, estado de UI, animación, casos y niveles
pnpm build      # estático listo para publicar
```

El laboratorio se guarda solo en el navegador (`localStorage`): al recargar se recupera tal como estaba. El botón `Vaciar laboratorio` también borra lo guardado.

Cada edición se puede deshacer: los botones `Deshacer` y `Rehacer` de la barra superior —y los atajos de siempre, `Ctrl+Z` para deshacer y `Ctrl+Y` o `Ctrl+Shift+Z` para rehacer— recorren los cambios de la sesión, también dentro de un nivel; mientras escribes en un campo de texto el atajo sigue siendo del navegador, y el historial no se guarda: al recargar se empieza sin él.

El resto de acciones —`Cargar ejemplo`, `Vaciar laboratorio`, `Abrir caso` y `Compartir caso`— están en `Más opciones`, con las mismas preguntas de siempre antes de tocar el laboratorio.

## Desafíos

El botón `Desafíos` de la barra superior abre veintidós niveles de dificultad creciente, de la ESO a Bachillerato: desde enchufar el primer portátil hasta encontrar tres averías mezcladas en la misma casa, pasando por configurar la red del router, pedir una dirección exacta, poner nombre a los equipos y llevar la WiFi al fondo del aula con un repetidor. Los cinco últimos son las casas de «Proyectos». Cada nivel trae su laboratorio inicial y una lista de objetivos que se revisa sola: los objetivos se leen como pasos numerados con su estado en palabras, en cuanto un equipo llega a Internet su paso pasa a «Conseguido», y con todos conseguidos el nivel queda superado. Los objetivos no son solo de cable: también piden una IP manual concreta, una red y un rango DHCP determinados, que un equipo se llame de una manera, que navegue por la banda de 5 GHz, o que el router y el móvil sigan en el sitio donde el nivel los colocó.

El undécimo nivel, «El móvil del fondo», es el del repetidor: el router está en un extremo del aula y el móvil en el otro, fuera de los dos círculos, así que no hay forma de unirlo a la WiFi. Acercar el móvil —o el router— sí le daría Internet, pero el nivel pide que los dos sigan donde están, y ese paso se ve en la lista de objetivos desde el primer segundo: la única salida es colocar un repetidor entre los dos, en un punto que cubra a ambos, y unir el móvil a la WiFi.

Los seis siguientes, dos de cada dificultad, van de la WiFi a las direcciones. «La WiFi apagada» y «Más rápido en 5 GHz» son fáciles: en el primero hay que encender la WiFi del router **y** volver a conectar el portátil y el móvil, porque apagarla los desengancha a todos; en el segundo, acercar el portátil al router hasta que entre por la banda de 5 GHz, que es más rápida pero llega menos lejos, sin mover el router. «Dos con la misma IP» y «El repetidor mal puesto» son medios: dos ordenadores con la misma dirección puesta a mano, y un repetidor que está fuera de la cobertura del router, así que el móvil sigue sin red hasta que se mueve el repetidor —el router y el móvil se quedan donde están—. «Se acabaron las direcciones» y «La casa con tres averías» son difíciles: el primero junta un rango DHCP de dos direcciones con una IP manual de otra subred, y el segundo mezcla tres fallos, uno de cada tema: la WiFi del router apagada, el móvil fuera de su alcance y un ordenador con la puerta de enlace mal puesta.

Se puede saltar al nivel que se quiera desde el primer día: la numeración es una sugerencia de recorrido, no un candado. El progreso (qué niveles están superados y por dónde ibas) se guarda en este navegador, sin cuentas ni registro, y sobrevive a una recarga.

Cada nivel indica su dificultad con una insignia que lleva la palabra y el color: fácil en verde, medio en naranja y difícil en rojo, según lo que pide superarlo y no según su número. Y cada tarjeta, igual que la franja del nivel abierto, dice en una línea qué se va a practicar en ese nivel.

Encima de la lista, un filtro —«Todos», «Fácil», «Medio», «Difícil» y «Proyectos», cada uno con su color y el número de niveles que tiene— deja a la vista solo los desafíos de un nivel o solo las casas de «Proyectos»; empieza en «Todos» cada vez que se abre el diálogo y no se guarda, y filtrar no cambia la numeración, ni las marcas de progreso, ni el nivel al que se entra. «Fácil», «Medio» y «Difícil» filtran por dificultad sobre todo el catálogo, así que las casas de «Proyectos» aparecen también en su dificultad.

El modo libre sigue siendo la pantalla inicial y funciona exactamente igual: los desafíos son una capa que se abre cuando se quiere. El laboratorio de un nivel es un laboratorio normal, así que también se puede exportar como caso. Y si con un nivel abierto se carga el ejemplo, se abre un caso o se vacía el laboratorio, el nivel se cierra y el modo libre recupera la pantalla.

### El panel del nivel

La franja del nivel abierto es compacta, para que el lienzo quepa en un portátil de 14 pulgadas. Su cabecera es una sola fila: el título, la insignia de dificultad —y «Proyecto» en las casas—, el progreso «2/4 objetivos», las estrellas de una casa con su texto («2 de 3 estrellas») y dos botones. «Ver enunciado» / «Ocultar enunciado» despliega el texto del nivel y la línea «Qué vas a practicar», que está abierto al entrar en el nivel y no se guarda; «Plegar» deja el panel en esa fila y «Desplegar» lo devuelve entero. Al entrar en otro nivel, el enunciado vuelve a estar abierto y el panel, desplegado, porque ese estado es el de la visita y no el del progreso.

Los objetivos son fichas pequeñas de una línea que se reparten por todo el ancho, no una columna a la izquierda: cada una conserva su número de paso y su palabra de estado («Conseguido», «Estás aquí» en el primero que queda, «Pendiente» en el resto), porque el color solo no llega a un lector de pantalla. En una casa, las fichas de «Buen diseño» y la línea de material van en la misma zona, con su propio título pequeño.

## Proyectos: la red de una casa

La categoría «Proyectos» son cinco desafíos más —«El piso de estudiantes» (fácil), «La casa familiar» (medio), «La casa con oficina» (difícil), «La casa de los abuelos» (medio) y «El piso compartido grande» (medio)— en los que no se monta un aula desde cero, sino la red de una casa entera sobre un plano cenital con sus habitaciones, sus muebles y sus paredes: el sofá y la Smart TV del salón, las camas de los dormitorios, los escritorios del estudio, de la oficina y del salón compartido, la encimera de la cocina, la bañera del baño, el pasillo largo de la casa de los abuelos con su galería y su cuarto de invitados y los árboles del jardín. Las habitaciones y los muebles son decorativos —no se guardan ni afectan a nada—; las paredes sí cuentan, y restan alcance a la WiFi (véase *Paredes*). El nombre de cada habitación se escribe en una esquina de la sala que ningún equipo tape, ni su nombre ni su etiqueta de estado: el plano mueve ese nombre a otra esquina cuando hace falta, y en las tres habitaciones que se quedaron sin ninguna libre —la oficina de la casa con oficina, el salón de la casa de los abuelos y el dormitorio del fondo del piso compartido— el equipo que la tapaba se corrió lo justo para dejarle sitio, sin cambiar ninguna distancia de ninguna lección.

Lo que cambia en un proyecto es que **los equipos del plano no se mueven**: el nodo Internet, el router y todos los equipos que trae el nivel llevan un candado, no se pueden arrastrar ni borrar, y solo se configuran. Lo que añade el alumnado —el switch, el repetidor, los cables— sí se mueve. Por eso la única salida de cada casa es la que la casa pide: en el piso de estudiantes, el cable de la fibra al WAN y unirse a la WiFi; en la casa familiar, cablear el estudio y colocar un repetidor para el dormitorio del fondo, que queda fuera del alcance del router; en la casa con oficina, un switch, porque los cinco PCs de sobremesa no caben en los cuatro puertos del router, y un repetidor, porque el móvil del jardín tampoco llega; y en la casa de los abuelos, un repetidor a mitad de la casa —ni en el salón ni en el dormitorio del fondo—, porque el portátil de ese dormitorio está dentro del alcance del router y pierde la WiFi por las paredes que tiene por medio, no por la distancia, mientras que el ordenador de sobremesa del salón no tiene radio y la Smart TV va mejor por cable; en el piso compartido grande, un switch para el salón, porque los cinco ordenadores de los compañeros de piso tampoco caben en los cuatro puertos, mientras que los tres dormitorios van por WiFi y no necesitan repetidor: todos llegan al router, y la consola del primer cuarto solo en 2,4 GHz, porque la pared de su habitación se come el 5 GHz. El objetivo es siempre el mismo: que naveguen todos los equipos conectables de la casa.

La paleta gana tres equipos para amueblar las casas, y también sirven en el modo libre: la **Smart TV** y la **consola** (cable o WiFi; la consola es un buen ejemplo de «mejor por cable») y la **impresora** (WiFi o cable, la comparte toda la casa). Los tres tienen un enchufe Ethernet, su radio y su dirección IP, así que se comportan como cualquier cliente: piden su dirección al router, se unen a la WiFi, se diagnostican y se exportan como un equipo más. En el filtro de «Desafíos» las casas llevan su etiqueta «Proyecto» junto a la insignia de dificultad, y el quinto botón, «Proyectos (5)», con un color propio que no es el de ninguna dificultad, deja a la vista solo las cinco casas.

### Buen diseño y estrellas

Cada casa se valora de una a tres estrellas, y solo las casas: los diecisiete desafíos clásicos no tienen estrellas ni objetivos de buen diseño, por resueltos que estén. La primera estrella es la de siempre —todo navega—; la segunda pide además los **objetivos de buen diseño**, que se leen en la misma zona de fichas que los obligatorios, con su propio título «Buen diseño» y la marca «Opcional»: la consola o la Smart TV por cable, la impresora con una IP fija, la Smart TV o el equipo de un cuarto por 5 GHz, los equipos renombrados con sentido. La tercera pide no haber añadido switches ni repetidores de más: cada casa dice cuántos admite y lo que no admite lo dice también, sin callar el cero («Como mucho 1 switch y 1 repetidor», «Sin switches y como mucho 1 repetidor», «Como mucho 1 switch y sin repetidores», «Sin switches ni repetidores»), y los cables nunca cuentan.

Las estrellas se ven en la cabecera del panel del nivel como ★★☆ y, al lado, en palabras («2 de 3 estrellas»): nunca son solo un símbolo ni solo un color, y siguen a la vista cuando el panel está plegado. Al superar una casa, el aviso dice las estrellas conseguidas y, si son menos de tres, qué falta para la siguiente: cumplir los objetivos de buen diseño o no pasarse de material.

La mejor marca de cada casa se guarda con el resto del progreso, en este navegador: se sube en cuanto el laboratorio gana más estrellas y nunca baja, así que repetir una casa ya resuelta no borra lo conseguido. La tarjeta de cada casa en «Desafíos» muestra esa mejor marca, y las casas que aún no tienen ninguna no muestran estrellas. Un progreso guardado antes de que existieran las estrellas se sigue leyendo tal cual, y una marca inválida se descarta al cargar.

### Paredes

Las cinco casas traen sus paredes: las exteriores y las interiores, con un hueco en cada puerta. Una pared resta alcance a la WiFi, y lo hace distinto en cada banda: cada pared que la señal atraviesa se lleva un **20 % del alcance de 2,4 GHz** y un **35 % del de 5 GHz**. Así, dos paredes dejan el 2,4 GHz en unos 288 de los 450 y el 5 GHz en unos 114 de los 270, que es la razón de que el 2,4 GHz llegue más lejos dentro de casa. Una puerta —un hueco entre dos paredes— no resta nada: la señal pasa por ella sin coste. El repetidor también las paga: su enlace con el router y su propia cobertura se miden con la misma regla.

Las paredes son del laboratorio: se guardan en este navegador y viajan en el caso exportado, y el alumnado no puede crearlas, moverlas ni borrarlas. Solo las traen las cinco casas: los diecisiete desafíos clásicos y el modo libre siguen exactamente como estaban. Las casas están recolocadas para que, con las paredes, cada lección siga en pie: el piso de estudiantes se resuelve sin material, la casa familiar necesita un repetidor para el dormitorio del fondo, la casa con oficina un switch para los cinco PCs y un repetidor para el móvil del jardín, la casa de los abuelos un repetidor a mitad de la casa para el dormitorio del fondo, y el piso compartido grande un switch para los cinco ordenadores del salón, sin repetidor.

### Paso de cables: las tomas de pared

En una casa de verdad el cable no atraviesa la pared por donde quiere: entra y sale por una toma. En las cinco casas pasa lo mismo. Cada casa trae puestas sus **tomas de pared** —una placa naranja con el borde oscuro y el dibujo del conector de red, con su ranura y sus contactos, dibujada sobre la pared del plano— y el alumnado no las coloca ni las mueve: las ve y decide. La placa es grande a propósito y se lee incluso con el lienzo alejado al 60 %, que es el mínimo del zoom: antes se perdía en la pared y había que buscarla. Al posar el puntero sobre ella, el navegador la nombra: «Toma de pared».

La regla se lee en el lienzo y es una sola: **un cable entre equipos de habitaciones distintas solo se puede tender si las dos habitaciones tienen toma**. Cuando la hay, el cable entra por la toma de una habitación y sale por la de la otra; el tramo que va por dentro de la pared —o por el techo, es indiferente— se dibuja **discontinuo y translúcido**, porque es el cable que no se ve. Dos habitaciones con toma se pueden unir siempre, sin emparejarlas: es el cableado de una casa real que llega a un cuadro común, y por una toma pasan todos los cables que hagan falta. Un cable dentro de la misma habitación no necesita toma.

La **fibra tampoco es una excepción**: entra en la casa por una toma, la de la habitación donde está el router, y el tramo que va de esa toma hasta Internet se dibuja discontinuo y translúcido, como el que cruza una pared. Por eso, en las cinco casas, la habitación del router tiene su toma: es lo que mantiene cada casa resoluble y sus tres estrellas a mano. Fuera de las casas —los desafíos clásicos y el modo libre—, ni las paredes ni las tomas existen, así que allí nada cambia: la fibra sigue siendo una línea recta del router al nodo Internet.

Si una habitación **no tiene toma**, sus equipos solo pueden conectarse por WiFi. Al intentar el cable, el aviso del lienzo y el bloque de conexiones del panel dicen cuál es el problema, con el nombre de la habitación que no la tiene: «No se puede pasar el cable de *Portátil-1* a *Router*: el dormitorio no tiene toma de pared. Conéctalo por WiFi.» Y un equipo ya cableado no puede mudarse a una habitación desde la que alguno de sus cables se quedaría sin camino.

Dónde está cada toma y qué habitación se queda sin ella:

- **El piso de estudiantes**: salón y recibidor, que es el cable que pide el objetivo de diseño de la Smart TV. Los dos dormitorios se quedan sin toma, así que **Ana y Leo solo pueden entrar por WiFi**.
- **La casa familiar**: salón y estudio, el cable de los dos PCs. El dormitorio del fondo no tiene toma: **su portátil va por WiFi**, y por eso la casa necesita el repetidor del pasillo.
- **La casa con oficina**: recibidor (donde se deja el switch), salón (el router), la oficina y los dos dormitorios de los PCs, que son las cinco habitaciones que cruzan sus cables. La cocina y el jardín se quedan sin toma; en el jardín solo hay un móvil, y un móvil no admite cable. Esta es la única casa sin un equipo de cable condenado al WiFi, y no es un olvido: los cinco PCs de sobremesa no tienen radio y son obligatorios, así que una habitación sin toma dejaría su PC sin red para siempre —un cable que se queda dentro de su propia habitación no llega al router de otra—. La regla se sigue viendo en el piso de estudiantes, en la casa familiar, en la de los abuelos y en el piso compartido.
- **La casa de los abuelos**: salón y cocina, la pareja que un cable podría cruzar (la impresora podría ir por cable, aunque su objetivo de diseño no lo pida). El dormitorio del fondo se queda sin toma: **su portátil va por WiFi y por el repetidor**, que es la lección de la casa.
- **El piso compartido grande**: salón y dormitorio del fondo. La consola del primer dormitorio y el portátil del dormitorio del medio se quedan sin toma, así que **solo pueden entrar por WiFi** —y el del medio es, además, el que conserva el 5 GHz—. El del fondo sí la tiene, con su móvil.

Las tomas, como las paredes, son del laboratorio: se guardan en este navegador, viajan en el caso exportado y se conservan al deshacer y rehacer. Solo las traen las cinco casas; los diecisiete desafíos clásicos y el modo libre no las tienen, así que en ellos la regla no se aplica y todo sigue exactamente como estaba.

Un laboratorio de una casa guardado con una versión anterior a las tomas se abre con las tomas de su casa: se reconocen por sus paredes, se quitan solo los cables que la regla no permite —la fibra incluida— y el aviso del lienzo dice cuántos se han quitado («Se han quitado 2 cables que no pueden pasar entre habitaciones sin toma»). Todo lo demás —equipos, posiciones, direcciones, nombres y el resto de los cables— se conserva, el laboratorio actualizado se vuelve a guardar, y a la segunda carga ya no hay nada que quitar ni que avisar.

## Misiones: un caso con objetivos

Un caso puede llevar, además del laboratorio y el enunciado, los objetivos que el alumnado tiene que cumplir: los mismos que un nivel, comprobados solos. No hace falta tocar el laboratorio para añadirlos; se añaden al exportar.

**Cómo se añaden.** Con el laboratorio montado, `Más opciones` → `Compartir caso`. Debajo de título, consigna y autor está la sección **Objetivos**: se elige el tipo —«Llega a Internet», «Navega por cable», «Navega por WiFi en una banda», «Navega con IP manual» o «Tiene un nombre concreto»—, se elige el equipo y, si el tipo lo pide, la banda o el nombre que tiene que llevar el equipo, y se pulsa `Añadir`. La lista de debajo enseña cada objetivo con la misma frase que leerá el alumnado («Portátil-1 llega a Internet»), y cada uno se quita con su `Quitar`. El desplegable de equipos solo ofrece los que pueden cumplir ese objetivo: para un objetivo de cable, los equipos con puerto Ethernet; para uno de WiFi, los que tienen radio; y para un nombre, cualquiera menos el nodo Internet. Se admiten doce objetivos, y el mismo objetivo no se puede repetir.

**Los extras.** Los tres son opcionales y solo viajan si hay al menos un objetivo; sin objetivos, el caso se exporta exactamente como antes y las secciones dicen que hace falta uno.

- **Buen diseño (opcional)**: el mismo constructor, hasta seis objetivos de diseño, que son los que dan de una a tres estrellas, como en las casas de «Proyectos».
- **Equipos fijos**: una casilla por equipo. Lo que se marca no se puede mover ni borrar, como los equipos de un proyecto: solo configurar.
- **Material (opcional)**: cuántos switches y cuántos repetidores admite el caso. Los dos vacíos significan que no hay límite; si se rellena uno solo, del otro no se admite ninguno.

**Volver a exportar.** Al compartir un caso que ya lleva misión, el diálogo aparece relleno con ella —objetivos, buen diseño, equipos fijos y material—, así que corregirla es editar lo que ya hay. Si alguno de esos objetivos hablaba de un equipo que el laboratorio ya no tiene, el diálogo lo deja fuera y lo dice, en vez de exportar un caso que no se puede abrir.

**El aviso de un objetivo imposible.** Un objetivo que las tomas de pared no dejan cumplir se marca en la lista con un aviso, sin impedir la exportación: «No se puede cumplir: Dormitorio no tiene toma de pared.» cuando no hay arreglo —los equipos que intervienen están fijos—, y «Solo se puede cumplir si el alumno mueve un equipo: Dormitorio no tiene toma de pared.» cuando al menos uno de ellos puede moverse. Para llegar a Internet hace falta una toma en la habitación del router (por ahí entra la fibra); un objetivo de cable necesita además el cable del equipo al router, y por tanto una toma en cada una de las dos habitaciones, salvo que los dos equipos estén en la misma. Los objetivos de WiFi solo piden la toma del router, y los de nombre, ninguna. El aviso se recalcula al marcar o desmarcar los equipos fijos, y nombra la habitación si se conoce el nivel; en un laboratorio libre dice «esa habitación».

**Lo que ve el alumnado.** Al abrir el caso, encima del lienzo aparece el panel de la misión con el título, la consigna y el autor, la lista de objetivos con su progreso («2/4 objetivos») y la frase de cada uno, los objetivos de buen diseño y la línea de material. Los equipos fijos llevan su candado y el material se cuenta como en las casas. Cuando se cumplen todos los objetivos, el panel avisa «¡Misión cumplida!» y, si el caso tiene buen diseño, dice las estrellas conseguidas.

## Publicación

La web de este proyecto es estática y está destinada a publicarse en <https://jmoredev.github.io/net-lab/> desde la rama `main`. El flujo de trabajo [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) es el que la publica: instala las dependencias, pasa los tests, compila y sube `dist/` a GitHub Pages.

Cada `push` a `main` vuelve a publicar la versión de esa rama, y también se puede lanzar a mano desde la pestaña *Actions* del repositorio (`workflow_dispatch`).

El `base: './'` de [`vite.config.ts`](vite.config.ts) es lo que hace que el sitio funcione servido desde el subdirectorio `/net-lab/`: las rutas del build son relativas, así que el mismo `dist/` sirve bajo cualquier subcarpeta.

## Flujo de trabajo

`main` no acepta pushes directos: el servidor los rechaza. Todo cambio entra por rama y pull request, sin excepciones.

```
git checkout -b feat/lo-que-sea
# ... cambios, tests en verde ...
git push -u origin feat/lo-que-sea
gh pr create --base main --head feat/lo-que-sea
gh pr merge --merge --delete-branch
```

El workflow de Pages corre los tests en cada push a `main`, así que un PR mergeado no se publica si la suite está en rojo.

## Documentación

- Especificación verificable, decisiones y bitácora: [`odd/tasks/net-lab.md`](odd/tasks/net-lab.md)

<a href="https://github.com/Gentleman-Programming/gentle-ai">
  <img width="220" src="https://raw.githubusercontent.com/Gentleman-Programming/gentle-ai/main/docs/assets/brand/built-with-gentle-ai.png" alt="Built with Gentle-AI" />
</a>
