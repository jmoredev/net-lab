# Net-Lab — Entregas: el alumno comparte su solución sin tocar la misión

Especificación v1.0, rama `feat/entregas`, desde `feat/misiones-avisos` en `456c3b5`.
Alcance: separar «publicar una misión» (docente) de «entregar la solución» (alumno). El alumno que abrió una misión recibida comparte su solución con un diálogo mínimo, sin los campos de la misión.
Estado: el usuario aprobó S143–S147 (L1–L2). D139 en adelante son decisiones del orquestador.

## Specs

**S143 — La petición.** «Ahora mismo en la app se puede diseñar un desafio/mision por el docente y compartirlo para que lo resuelvan los alumnos con restricciones, esto ha hecho que el menú de compartir crezca para poder ponerle todos los requisitos. Sin embargo, cuando los alumnos resuelvan la mision/desafio y lo tengan que compartir con el docente, no deben de poder modificar restricciones, deben de compartir simplemente su solución, por lo que el menú de compartir tendría muchos campos inútiles, ¿como resolvemos esto?»

**S144 — Cómo se decide el modo.** Opción aprobada: «Por origen del caso (recibido vs propio)». Descripción aceptada: «sin roles, se deriva de abrir link/archivo vs exportar desde el editor.» Un caso con misión abierto por link o archivo es `recibido`; un caso exportado desde el editor es `propio`.

**S145 — Diálogo de entrega.** Propuesta aceptada: «Con una misión recibida en pantalla, "Compartir" pasa a **"Entregar solución"**» y abre un diálogo mínimo: «resumen de la misión (solo lectura) + "Tu nombre" + estrellas + link». La misión (título, consigna, objetivos, buen diseño, equipos fijos, material) viaja tal cual, sin campos para editarla.

**S146 — Volver al editor.** Propuesta aceptada: «En "Más opciones" queda **"Editar como misión nueva"**, para el docente que abre el caso de un colega y quiere adaptarlo.» Es una vía explícita, no accidental.

**S147 — La entrega en el payload.** Propuesta aceptada: «un bloque opcional `entrega: { alumno }`, para que la app del docente, al abrir el link, sepa que es una entrega y no una misión nueva y lo muestre distinto ("Entrega de Juan — 2★")». Los links anteriores siguen abriendo igual.

**S148 — Integridad.** Opción aprobada: «Solo UX: ocultar campos». Descripción aceptada: «Suficiente para uso en aula sin trampas deliberadas.» No se compara ni se reevalúa contra una copia del docente.

## Decisiones

**D139 — `entrega` en el payload.** `entrega: { alumno }` va después de `mision` y solo junto a ella. Un `entrega` mal formado o sin `mision` es `esquema-invalido` en `entrega` o `entrega.alumno`. `alumno` no puede quedar vacío tras recortar y tiene el tope de `autor` (`MAX_CASE_AUTHOR`). Sin entrega, el payload es byte a byte el de hoy.

**D140 — Origen y entrega en el caso guardado.** `StoredCase` suma `origin: 'own' | 'received'` y `submission`. Solo con misión se escriben `origen: "recibido"` y `entrega`; si faltan se lee `own` y `null`, así que un caso guardado de antes es propio. Una `entrega` guardada ilegible se descarta y el caso carga igual.

**D141 — Menú.** Con una misión recibida, «Compartir caso» pasa a «Entregar solución» y aparece «Editar como misión nueva», que deja el caso como propio, sin entrega, y abre el diálogo de hoy. Exportar desde el editor deja el caso propio. Abrir por link o por archivo lo deja recibido.

**D142 — Diálogo de entrega.** Muestra título y consigna en solo lectura, el progreso y las estrellas, «Tu nombre» (obligatorio para copiar o descargar) y el link. La misión viaja tal cual; si no se puede codificar, por ejemplo porque el alumno borró un equipo que nombra un objetivo, el diálogo dice el motivo con el catálogo de siempre. El panel de misión de un caso con entrega muestra «Entrega de X».

## Tasks

| ID | Specs | Ruta | Commit |
| --- | --- | --- | --- |
| T1 — Dominio: bloque opcional `entrega` en el caso (escribir, leer, validar) y origen del caso guardado | S144, S147, D139, D140 | inline, test primero; verify independiente (pass); revisión nativa aprobada tras una corrección (R3-001) | df5b4d3, 3a3887b |
| T2 — UI: diálogo de entrega, menú según origen, «Editar como misión nueva», panel «Entrega de X», i18n | S144–S148, D141, D142 | inline, test primero; assess medio, revisión no debida | 1dcd4cb |
| T3 — README y verificación (build; navegador pendiente: sin herramienta de navegador en esta sesión) | S143–S148 | inline | (commit de docs) |

## Log

**L1** — Petición original del usuario, literal: «Ahora mismo en la app se puede diseñar un desafio/mision por el docente y compartirlo para que lo resuelvan los alumnos con restricciones, esto ha hecho que el menú de compartir crezca para poder ponerle todos los requisitos. Sin embargo, cuando los alumnos resuelvan la mision/desafio y lo tengan que compartir con el docente, no deben de poder modificar restricciones, deben de compartir simplemente su solución, por lo que el menú de compartir tendría muchos campos inútiles, ¿como resolvemos esto?»

**L2** — Respuestas del usuario a la propuesta: modo «Por origen del caso (recibido vs propio)»; integridad «Solo UX: ocultar campos»; alcance «Sí, como feature trackeada».

**L3** — Riesgo: item 3 (cambia el formato del payload y del caso guardado que ya consumen los links compartidos); `entrega` es opcional para mantener los links viejos.

**L4** — Evidencia: `npx vitest run` 108 archivos / 1437 tests en verde; `npx tsc --noEmit` y `npm run build` limpios. T1 con verify independiente (pass) y revisión nativa aprobada tras corregir R3-001 (aviso informativo: el nombre del alumno queda en localStorage, como `autor`). T2: assess medio, revisión no debida. Cambio de comportamiento pedido: reexportar una misión importada pasa por «Editar como misión nueva» (`exportMission.test.tsx` actualizado). Queda pendiente la prueba manual en navegador.
