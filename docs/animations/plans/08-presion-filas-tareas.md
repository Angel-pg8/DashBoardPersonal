# 08 — Presión en filas de tareas y «Desvincular»: el mismo hundimiento que el resto

- **Status**: DONE
- **Commit**: 4a94681
- **Severity**: MEDIUM
- **Category**: 3. Physicality & origin (feedback de presión ausente en controles de alta frecuencia)
- **Estimated scope**: 1 archivo (`src/styles/index.css`), ~5 líneas

## Problem

Los controles propios de cada fila de tareas no están en el grupo `:active` que hunde botón, icono, chip, nav y FAB (`index.css:46`), así que no tienen feedback de presión: solo cambia su color (en 150 ms) al soltarlos. El checkbox de completar (`TaskItem.tsx:40-49`) es la acción más frecuente de «To do» — marcar/desmarcar tareas al revisar la lista — y aun así responde con menos feedback que un chip del registro rápido. «Desvincular» (`PomodoroTimer.tsx:266-273`) ni siquiera tiene transición de color.

```css
/* src/styles/index.css:46,199,225,238 — current */
.button:not(:disabled):active, .icon-button:not(:disabled):active, .chip:not(:disabled):active, .nav-item:active, .fab:active { transform: translateY(1px) scale(.98); }
.pomodoro-hero__task-detach { min-height: 44px; padding: 0 .5rem; border: 0; background: transparent; color: var(--color-muted); font-size: .8125rem; text-decoration: underline; cursor: pointer; }
.task-item__checkbox { display: grid; place-items: center; min-width: 44px; min-height: 44px; padding: 0; border: 2px solid var(--color-line); border-radius: 8px; background: transparent; color: var(--accent); cursor: pointer; flex-shrink: 0; transition: border-color 150ms var(--ease-out), background-color 150ms var(--ease-out); }
.task-item__action-btn { display: grid; place-items: center; min-width: 44px; min-height: 44px; padding: 0; border: 0; background: transparent; color: var(--color-muted); border-radius: 8px; cursor: pointer; transition: color 150ms var(--ease-out); }
```

## Target

Mismo hundimiento que el resto (`translateY(1px) scale(.98)`), transicionando solo `transform`/`opacity` en 150 ms `var(--ease-out)`; las transiciones de color existentes se conservan tal cual. El estado (check, tachado, distintivo «Actual») sigue cambiando al instante al soltar: nada de esto retrasa el marcado.

```css
.button:not(:disabled):active, .icon-button:not(:disabled):active, .chip:not(:disabled):active, .nav-item:active, .fab:active, .task-item__checkbox:active, .task-item__action-btn:active, .pomodoro-hero__task-detach:active { transform: translateY(1px) scale(.98); }
.pomodoro-hero__task-detach { /* …igual… */ transition: transform 150ms var(--ease-out), opacity 150ms var(--ease-out), color 150ms var(--ease-out); }
.task-item__checkbox { /* …igual… */ transition: border-color 150ms var(--ease-out), background-color 150ms var(--ease-out), transform 150ms var(--ease-out), opacity 150ms var(--ease-out); }
.task-item__action-btn { /* …igual… */ transition: color 150ms var(--ease-out), transform 150ms var(--ease-out), opacity 150ms var(--ease-out); }
```

## Repo conventions to follow

- El valor de presión y su transición son los del Plan 01 / `.button` (`index.css:45-46`): `translateY(1px) scale(.98)` con `transform 150ms var(--ease-out), opacity 150ms var(--ease-out)`. Copiar, no inventar.
- Las transiciones de color ya existentes en `.task-item__checkbox` (225) y `.task-item__action-btn` (238) se quedan: se añade `transform`/`opacity` a la misma lista, nunca una segunda propiedad `transition`.
- El easing es siempre el token `--ease-out` (`index.css:15`).

## Steps

1. En `src/styles/index.css:46`, añadir al grupo `:active` los selectores `.task-item__checkbox:active, .task-item__action-btn:active, .pomodoro-hero__task-detach:active` (antes de la llave de apertura, con el mismo bloque `transform: translateY(1px) scale(.98);`).
2. En `src/styles/index.css:199` (`.pomodoro-hero__task-detach`), añadir `transition: transform 150ms var(--ease-out), opacity 150ms var(--ease-out), color 150ms var(--ease-out);`.
3. En `src/styles/index.css:225` (`.task-item__checkbox`), añadir `, transform 150ms var(--ease-out), opacity 150ms var(--ease-out)` al final de su lista `transition` existente.
4. En `src/styles/index.css:238` (`.task-item__action-btn`), añadir `, transform 150ms var(--ease-out), opacity 150ms var(--ease-out)` al final de su lista `transition` existente.
5. Reduced-motion: añadir dentro del bloque `@media (prefers-reduced-motion: reduce)` existente (`index.css:265`) las reglas `.task-item__checkbox, .task-item__action-btn, .pomodoro-hero__task-detach { transition: opacity 150ms var(--ease-out); }` y el `:active` con `transform: none; opacity: .75;` para esos tres selectores, en la misma forma que el resto de controles. Si el Plan 04 ya se ejecutó, su bloque ya los lista: no duplicar.

## Boundaries

- Do NOT tocar `.task-item__content` (`index.css:227`, el `<div onClick>` del título en `TaskItem.tsx:52`): no es un botón; abrir el sheet al tocar el título ya es la respuesta, y hundir el texto movería el título/meta bajo el dedo.
- Do NOT animar la aparición del check (`TaskItem.tsx:48`), el tachado (`index.css:224`), la entrada/salida de filas ni el distintivo «Actual» (`TaskItem.tsx:73-89`): marcar y desmarcar es alta frecuencia y debe ser instantáneo (ver auditoría, extensión To do).
- Do NOT tocar las reglas `:hover` (`index.css:200,239-240`): las gatea el Plan 07. Este plan solo añade presión y transiciones.
- Do NOT cambiar ningún color, tamaño ni el grupo `:active` existente más allá de añadir los tres selectores. Sin dependencias nuevas: CSS puro.
- Mientras el Pomodoro corre, la presión solo se nota bajo el dedo (150 ms al mantener pulsado); nada se mueve por sí solo en pantalla.

## Verification

- **Mechanical**: `npm run build`, `npm run lint`, `npm run test` sin errores (salida esperada: build limpio con el service worker actualizado).
- **Feel check**: en el iPhone (o preview a 390 px), en «To do»:
  - Pulsar repetidamente el checkbox de una tarea (marcar/desmarcar rápido, diez veces): la casilla se hunde suave en ~150 ms igual que un botón, y al soltar el check/tachado cambian al instante, sin retraso perceptible. Ningún toque se pierde por la animación.
  - Pulsar llama (fijar como actual), lápiz (editar) y borrar: el mismo hundimiento; el distintivo «Actual» y el fondo de la fila aparecen sin desplazamiento.
  - Con un foco corriendo, pulsar «Desvincular»: se hunde igual que el resto y nada más se mueve en pantalla.
  - En DevTools (panel Animations, reproducción al 10 %) confirmar que solo se animan `transform`/`opacity` (y los colores ya existentes, sin tocar).
  - Con «Reducir movimiento» activado en iOS, la presión baja la opacidad sin encoger.
- **Done when**: build/lint/test en verde y checkbox, botones de fila y «Desvincular» responden al pulso con la misma suavidad que botón/icono/chip, sin que marcar tareas pierda instantaneidad.
