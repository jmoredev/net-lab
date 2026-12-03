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

## Tasks

| ID | Specs | Ruta | Commit |
| --- | --- | --- | --- |
| T1 — Propuesta de diseño: sincronizar el sistema de diseño y tres direcciones en `design/interfaz-aula/` | S91, S86–S90 | inline | hecho, sin commit (espera la elección) |
| T2 — Bloque 1: vocabulario unificado, glosario «?» y panel por niveles de detalle | S86, S90 | pendiente de T1 | — |
| T3 — Bloque 2: estados y mensajes que no confunden | S87, S90 | pendiente de T1 | — |
| T4 — Bloque 3: bienvenida, estado vacío y Desafíos destacado | S88, S90 | pendiente de T1 | — |
| T5 — Bloque 4: legible en 1366×768 y en el proyector | S89, S90 | pendiente de T1 | — |

## Log

- **L1** — Petición original: «Quiero que me revises la interfaz de este proyecto porque he cambiado de orquestador, el objetivo es el mismo que sea un proyecto totalmente didáctico para alumnado de ESO y Bachillerato que todavía no tiene conocimiento sobre redes por lo que la interfaz debe de ser amigable para ellos y fácil de usar»
- **L2** — Revisión entregada (solo lectura): capturas a 1366 y 1024 px más una auditoría del código. Los hallazgos principales: el lienzo no se lee a 1024 px, la jerga aparece antes que las analogías, el panel muestra todo abierto, se mezclan Laptop/Smartphone con portátil/móvil, el icono de WiFi rojo aparece en un equipo que sí navega y falta un «por dónde empiezo».
- **L3** — El usuario: «Mis alumnos usan PCs en el aula». Elige los cuatro bloques (S86–S89).
- **L4** — El usuario: «Además dame una propuesta de diseño de la interfaz con design». El diseño va antes que la implementación.
- **L5** — Diseño entregado en `design/interfaz-aula/`, con el sistema sincronizado en `design/system.md` y `design/system.html` desde `src/styles.css`. Artboards a 1366×768: `01-ficha-amable.html` (misma estructura, panel rehecho), `02-mision-guiada.html` (columna de misión y pestañas), `03-lienzo-protagonista.html` (panel abajo y diccionario fijo) y `04-bienvenida.html` (común a las tres). Falta que el usuario elija una dirección; las otras quedan como alternativas.
- **L6** — Recomendación: la 01 como base, con los pasos de la 02 en la franja del nivel, el diccionario completo en «Más opciones» y la 04. Se propone un artboard 05 combinado antes de implementar. El usuario: «Son portátiles de 15 pulgadas en llo que trabajan». S90 se reescribe con el touchpad y el área útil real.
- **L7** — El usuario: «Si, haz el artboard». Se añade `design/interfaz-aula/05-combinada-portatil.html` (1366×620): la estructura de la 01, los pasos de la 02 en la franja del nivel, el cableado por clics («¿A qué equipo lo enchufas?», que usa el primer enchufe libre), enchufes de 22 px con resaltado y etiqueta al pasar el puntero, y equipos que reciben el foco. Pendiente: que el usuario lo apruebe para pasarlo a implementar.
