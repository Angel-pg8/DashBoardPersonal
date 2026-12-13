# Planes de animación — índice

- **Base**: `main` @ `4a94681` (incluye el merge de Tareas + Pomodoro, `982dae5`). Cada plan es autocontenido (valores exactos, sin referencias a la auditoría) y está pensado para ejecutarse en una sesión con un commit.
- **Ubicación**: `docs/animations/plans/` (la skill `improve-animations` usa `plans/` en la raíz del repo; aquí se adapta a la ruta pedida en esa sesión).

| Nº | Plan | Severidad | Estado | Depende de |
|---|---|---|---|---|
| 01 | [Unificar el feedback de presión y dar entrada al FAB](01-presion-consistente-y-fab.md) | MEDIUM | DONE | — |
| 08 | [Presión en filas de tareas y «Desvincular»](08-presion-filas-tareas.md) | MEDIUM | DONE | — (mismo tema que el 01; va detrás por leverage) |
| 02 | [Quitar el desplazamiento de la entrada de página](02-pagina-solo-opacidad.md) | HIGH | DONE | — |
| 03 | [Sheet: entrada y salida simétricas e interrumpibles, cierre por velocidad](03-sheet-simetrico-y-velocity.md) | HIGH | DONE | — (ver nota reduced-motion) |
| 04 | [Reduced-motion por superficie y limpieza de la splash](04-reduced-motion-y-splash.md) | MEDIUM | DONE | — (si 01/03/08 ya se aplicaron, ver su paso 1) |
| 05 | [Transición de color del acento (franja), del estado de presupuesto y del acento en To do](05-color-acento-y-presupuesto.md) | MEDIUM | DONE | — |
| 06 | [Dar salida al toast](06-toast-salida.md) | MEDIUM | DONE | — (ver nota reduced-motion) |
| 07 | [Baseline móvil nativo (tap highlight, touch-action, overscroll, selección y hover gateado)](07-baseline-movil-nativo.md) | LOW | DONE | Independiente; puede adelantarse |

**Orden recomendado (ejecución)**: ~~01~~ → ~~08~~ → ~~02~~ → ~~03~~ → ~~04~~ → ~~05~~ → ~~06~~ → ~~07~~.

01 va primero por leverage (impacto en cada toque ÷ riesgo casi nulo); el 08 continúa el mismo tema de presión sobre la acción más frecuente de «To do» (marcar tareas) y va antes que el 04 para que el bloque `prefers-reduced-motion` nazca ya con sus selectores. 03 es el de mayor impacto en la sensación del registro rápido (y alcanza también a los sheets de tarea y de ajustes del Pomodoro sin tocarlos). El 04 deja el bloque reducido en su forma final: si se ejecuta antes que el 01, el 03 o el 08, esos planes indican cómo no duplicar sus guardas. El 07 es independiente y puede adelantarse antes de la próxima ronda de pruebas en iPhone.

**To do / Pomodoro**: el timer no se anima mientras corre — sin barra o anillo de progreso, sin pulso y sin flip de dígitos; solo cambia el texto cada segundo (así está y así se queda, salvo el `aria-live` del Plan 04). Marcar una tarea sigue siendo instantáneo: el Plan 08 solo añade el hundimiento bajo el dedo. Los sheets de tarea y de ajustes se benefician del Plan 03 por reutilizar el `Sheet` compartido sin tocarlos.
