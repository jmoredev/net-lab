# Net-Lab

Simulador de red didáctico y liviano, al estilo Packet Tracer pero mucho más simple, para alumnado de 4.º de ESO y Bachillerato. Se monta un laboratorio en el navegador: router, switch, portátiles, sobremesas y móviles conectados por cable o WiFi, con direcciones IP y MAC visibles, un diagnóstico que explica por qué un equipo no llega a Internet y una animación del recorrido de un paquete.

Aplicación web estática (React + TypeScript + Vite), pensada para publicarse en GitHub Pages. Interfaz en español de España; código y tests en inglés.

El diagnóstico no se regala: al abrir un equipo que falla, el panel pregunta primero por qué crees que no llega a Internet, ofrece una pista si se pide y enseña la frase completa del problema real —con su IP, su puerto o el nombre del equipo— solo después de que arriesgues tu predicción, y sin guardar nada: el quiz vive en la memoria de la sesión y al recargar la página se vuelve a preguntar.

El lienzo se lee a 1366×620 y en proyector: cada equipo lleva su nombre y su IP, debajo la etiqueta «✓ Navega» o «✕ Sin Internet» —el símbolo y la palabra, nunca solo el color—, y cada enchufe se dibuja con su número y una zona de acierto amplia: al pasar el puntero o al llegar con el tabulador, el enchufe se rodea de azul y dice «LAN 3 · libre» u «Ocupado por Portátil-1». Los nombres se leen en unidades del lienzo (22) y las etiquetas de los enchufes en 16, así que siguen creciendo con la ventana sin mover ni un equipo ni un puerto de su sitio: los laboratorios y los casos guardados dependen de esa geometría. La barra superior va en una sola fila y la página no se desplaza: lo que se desplaza es el panel.

El panel de un equipo pone delante lo que hace falta —el tipo, si llega a Internet, el diagnóstico, cómo se conecta y su dirección en la red— y deja plegado lo técnico: la MAC, los enchufes y los cables, el envío de un paquete de prueba y el diccionario de conceptos. Cada término con analogía (IP, MAC, DHCP, puerta de enlace, WiFi, cable) lleva un «?» que abre su explicación justo debajo, y las secciones plegadas se cierran al cambiar de equipo.

Cablear no exige arrastrar: en «¿Cómo se conecta?» se elige «Con cable» y se pulsa el equipo de destino —con sus enchufes libres a la vista, o «Internet» para el WAN del router— y el cable entra por el primer enchufe libre; el mismo sitio dice a dónde va y permite desenchufarlo. El enchufe concreto se elige en «Detalles técnicos». El WiFi tiene un solo botón: «Conectar por WiFi», que enciende la radio si estaba apagada y se une a la red del router en un solo paso, y «Desconectar de la WiFi», que solo deja la red. Los errores de esas acciones se leen junto al botón que los provoca, no en el aviso de arriba.

La primera vez que se abre la aplicación aparece una bienvenida que explica qué es Net-Lab en tres pasos y ofrece el primer desafío; se recuerda en el navegador, no vuelve a salir y nunca se abre encima de un enlace de caso. La barra superior deja una sola acción principal, `Desafíos`, con `Deshacer` y `Rehacer` al lado y el resto —`Diccionario de redes`, `Cómo funciona`, `Cargar ejemplo`, `Vaciar laboratorio`, `Abrir caso` y `Compartir caso`— dentro de `Más opciones`, un menú que se abre con Enter o Espacio, se recorre con las flechas y se cierra con Escape. El diccionario reúne en un solo diálogo todas las analogías del panel, cada concepto plegado y en el idioma en pantalla. Los objetivos de cada nivel se leen como pasos numerados, con su palabra visible («Conseguido», «Estás aquí» en el primero que queda, «Pendiente» en el resto) y una línea de qué se practica en ese nivel, tanto en la franja como en su tarjeta.

**Estado:** en construcción sobre una especificación cerrada. Dominio y UI funcionando, con 707 tests en verde.

## Uso en el aula

```
pnpm install
pnpm dev        # laboratorio en http://localhost:5173
pnpm test       # 707 tests: dominio, estado de UI, animación, casos y niveles
pnpm build      # estático listo para publicar
```

El laboratorio se guarda solo en el navegador (`localStorage`): al recargar se recupera tal como estaba. El botón `Vaciar laboratorio` también borra lo guardado.

Cada edición se puede deshacer: los botones `Deshacer` y `Rehacer` de la barra superior —y los atajos de siempre, `Ctrl+Z` para deshacer y `Ctrl+Y` o `Ctrl+Shift+Z` para rehacer— recorren los cambios de la sesión, también dentro de un nivel; mientras escribes en un campo de texto el atajo sigue siendo del navegador, y el historial no se guarda: al recargar se empieza sin él.

El resto de acciones —`Cargar ejemplo`, `Vaciar laboratorio`, `Abrir caso` y `Compartir caso`— están en `Más opciones`, con las mismas preguntas de siempre antes de tocar el laboratorio.

## Desafíos

El botón `Desafíos` de la barra superior abre diez niveles de dificultad creciente, de la ESO a Bachillerato: desde enchufar el primer portátil hasta repartir a mano las direcciones de un aula entera, pasando por configurar la red del router, pedir una dirección exacta y poner nombre a los equipos. Cada nivel trae su laboratorio inicial y una lista de objetivos que se revisa sola: los objetivos se leen como pasos numerados con su estado en palabras, en cuanto un equipo llega a Internet su paso pasa a «Conseguido», y con todos conseguidos el nivel queda superado. Los objetivos no son solo de cable: también piden una IP manual concreta, una red y un rango DHCP determinados, o que un equipo se llame de una manera.

Se puede saltar al nivel que se quiera desde el primer día: la numeración es una sugerencia de recorrido, no un candado. El progreso (qué niveles están superados y por dónde ibas) se guarda en este navegador, sin cuentas ni registro, y sobrevive a una recarga.

Cada nivel indica su dificultad con una insignia que lleva la palabra y el color: fácil en verde, medio en naranja y difícil en rojo, según lo que pide superarlo y no según su número. Y cada tarjeta, igual que la franja del nivel abierto, dice en una línea qué se va a practicar en ese nivel.

El modo libre sigue siendo la pantalla inicial y funciona exactamente igual: los desafíos son una capa que se abre cuando se quiere. El laboratorio de un nivel es un laboratorio normal, así que también se puede exportar como caso. Y si con un nivel abierto se carga el ejemplo, se abre un caso o se vacía el laboratorio, el nivel se cierra y el modo libre recupera la pantalla.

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
