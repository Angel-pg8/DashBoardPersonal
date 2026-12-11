# Planes de animación — índice

- **Base**: `main` @ `e5662b0`. Cada plan es autocontenido (valores exactos, sin referencias a la auditoría) y está pensado para ejecutarse en una sesión con un commit.
- **Ubicación**: `docs/animations/plans/` (la skill `improve-animations` usa `plans/` en la raíz del repo; aquí se adapta a la ruta pedida en esta sesión).

| Nº | Plan | Severidad | Estado | Depende de |
|---|---|---|---|---|
| 01 | [Unificar el feedback de presión y dar entrada al FAB](01-presion-consistente-y-fab.md) | MEDIUM | TODO | — |
| 02 | [Quitar el desplazamiento de la entrada de página](02-pagina-solo-opacidad.md) | HIGH | TODO | — |
| 03 | [Sheet: entrada y salida simétricas e interrumpibles, cierre por velocidad](03-sheet-simetrico-y-velocity.md) | HIGH | TODO | — (ver nota reduced-motion) |
| 04 | [Reduced-motion por superficie y limpieza de la splash](04-reduced-motion-y-splash.md) | MEDIUM | TODO | — (si 01/03 ya se aplicaron, ver su paso 1) |
| 05 | [Transición de color del acento (franja) y del estado de presupuesto](05-color-acento-y-presupuesto.md) | MEDIUM | TODO | — |
| 06 | [Dar salida al toast](06-toast-salida.md) | MEDIUM | TODO | — (ver nota reduced-motion) |
| 07 | [Baseline móvil nativo (tap highlight, touch-action, overscroll, selección)](07-baseline-movil-nativo.md) | LOW | TODO | Independiente; puede adelantarse |

**Orden recomendado**: 01 → 02 → 03 → 04 → 05 → 06 → 07.
01 va primero por leverage (impacto en cada toque ÷ riesgo casi nulo); 03 es el de mayor impacto en la sensación del registro rápido. El 04 deja el bloque `prefers-reduced-motion` en su forma final: si se ejecuta antes que el 01 o el 03, esos planes indican cómo no duplicar sus guardas.

**Rama**: todos fueron escritos contra `main` @ `e5662b0`. La rama `Pomodoro` @ `89246aa` (sin mergear) comparte `src/styles/index.css` — los fragmentos «antes» de estos planes son idénticos en ambas ramas salvo lo anotado en `docs/animations/AUDIT.md` §Solape. Ejecutar un plan por sesión, con commit, y no tocar las zonas de tareas/pomodoro del CSS.
