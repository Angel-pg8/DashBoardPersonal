# 05 — Transición de color del acento (franja) y del estado de presupuesto

- **Status**: TODO
- **Commit**: 4a94681
- **Severity**: MEDIUM
- **Category**: 2. Easing & duration / 7. Cohesion (cambios de color sin transición)
- **Estimated scope**: 1 archivo (`src/styles/index.css`), ~8 líneas

## Problem

Al cambiar la franja horaria (`data-tone` en `<html>`, recalculada al abrir, al volver a primer plano y cada minuto en `src/App.tsx:90-97`), toda la interfaz pasa de un acento a otro en un solo frame: el botón primario, el FAB y los chips de «Más» no transicionan ningún color. Lo mismo pasa con la barra de presupuesto: crece suave con `transform` pero su color de estado (ámbar al 80 %, rojo al exceder) salta de golpe a mitad de camino. `DESIGN.md` §4 permite expresamente una transición corta (≤400 ms) en color/`background-color` de pocos elementos; hoy solo la píldora de navegación la tiene (`index.css:84`).

En «To do» pasa igual con los consumidores de acento que aún no transicionan: el punto de estado del Pomodoro (`index.css:191-194`), el contador de pomodoros de la fila (`:236`), el distintivo «Actual» (`:241`) y el icono de la tarjeta de foco en Inicio (`:244`). Otros ya lo hacen y no se tocan: puntos de ciclo (`:204`), checkbox (`:225`) y fondo de la fila actual (`:222`).

```css
/* src/styles/index.css:45,88,93,152,191,236,241,244 — current */
.button { min-height: 44px; border: 1px solid transparent; border-radius: 10px; padding: .65rem 1rem; font-weight: 700; transition: transform 150ms var(--ease-out), opacity 150ms var(--ease-out); }
.fab { position: fixed; z-index: 15; right: max(1rem, env(safe-area-inset-right)); bottom: calc(5.75rem + env(safe-area-inset-bottom)); display: grid; place-items: center; width: 56px; height: 56px; border: 0; border-radius: 999px; color: var(--color-black); background: var(--accent); transition: transform 150ms var(--ease-out), opacity 150ms var(--ease-out); }
.tone-options .chip { text-align: left; }
.budget-progress__fill { display: block; width: 100%; height: 100%; transform-origin: left center; background: var(--accent); transition: transform 200ms var(--ease-out); }
.pomodoro-hero__status-indicator { width: 8px; height: 8px; border-radius: 99px; background: var(--color-muted); }
.task-item__badge--pomodoro { color: var(--accent); }
.task-item__current-badge { display: inline-flex; align-items: center; padding: .25rem .55rem; border-radius: 999px; background: var(--accent); color: var(--color-black); font-size: .75rem; font-weight: 750; }
.current-task-card__icon { color: var(--accent); flex-shrink: 0; }
```

## Target

`background-color 200ms var(--ease-out)` añadido a las transiciones existentes; en los chips de la página «Más» también `border-color` y `color` porque su estado seleccionado es fondo+borde+texto:

```css
.button { /* …igual… */ transition: transform 150ms var(--ease-out), opacity 150ms var(--ease-out), background-color 200ms var(--ease-out), color 200ms var(--ease-out); }
.fab { /* …igual… */ transition: transform 150ms var(--ease-out), opacity 150ms var(--ease-out), background-color 200ms var(--ease-out); }
.tone-options .chip { text-align: left; transition: background-color 200ms var(--ease-out), border-color 200ms var(--ease-out), color 200ms var(--ease-out); }
.budget-progress__fill { /* …igual… */ transition: transform 200ms var(--ease-out), background-color 200ms var(--ease-out); }
.pomodoro-hero__status-indicator { /* …igual… */ transition: background-color 150ms var(--ease-out); }
.task-item__badge--pomodoro { /* …igual… */ transition: color 200ms var(--ease-out); }
.task-item__current-badge { /* …igual… */ transition: background-color 200ms var(--ease-out); }
.current-task-card__icon { /* …igual… */ transition: color 200ms var(--ease-out); }
```

## Repo conventions to follow

- Exemplar a imitar: la píldora de navegación (`index.css:84`) ya transiciona `background-color 150ms var(--ease-out)` junto a `transform`/`opacity`. Aquí se usa 200 ms porque el cambio lo dispara el reloj o un toque en ajustes, no una pulsación de alta frecuencia.
- Segundo ejemplar, ya en «To do»: los puntos de ciclo (`index.css:204`) transicionan `background-color`/`border-color` en 150 ms; por eso el punto de estado usa también 150 ms (el cambio de estado es su caso principal y el de tono queda cubierto con el mismo valor).
- Las transiciones se añaden a la lista existente de cada regla; nunca declarar una segunda propiedad `transition` (sobreescribiría la anterior).
- El cambio de variable (`--accent` en `:root[data-tone=…]`, `index.css:20-23`) dispara la transición en las propiedades que la consumen; no hay que tocar `tone.ts` ni `App.tsx`.

## Steps

1. `src/styles/index.css:45` (`.button`): añadir `, background-color 200ms var(--ease-out), color 200ms var(--ease-out)` al final de la lista `transition` existente.
2. `src/styles/index.css:88` (`.fab`): añadir `, background-color 200ms var(--ease-out)` al final de su `transition`.
3. `src/styles/index.css:93` (`.tone-options .chip`): añadir `transition: background-color 200ms var(--ease-out), border-color 200ms var(--ease-out), color 200ms var(--ease-out);` a la regla existente.
4. `src/styles/index.css:152` (`.budget-progress__fill`): añadir `, background-color 200ms var(--ease-out)` al final de su `transition`. Las clases de estado (`--warning` línea 153, `--exceeded` línea 154) no se tocan.
5. `src/styles/index.css:191` (`.pomodoro-hero__status-indicator`): añadir `transition: background-color 150ms var(--ease-out);` a la regla base. Las clases de estado (`--running` línea 192, `--paused` línea 193, `--completed` línea 194) no se tocan: el fundido es solo de color, sin pulso.
6. `src/styles/index.css:236` (`.task-item__badge--pomodoro`): añadir `transition: color 200ms var(--ease-out);`.
7. `src/styles/index.css:241` (`.task-item__current-badge`): añadir `transition: background-color 200ms var(--ease-out);`.
8. `src/styles/index.css:244` (`.current-task-card__icon`): añadir `transition: color 200ms var(--ease-out);`.

## Boundaries

- Do NOT añadir la transición a `.chip` general (línea 62): en el registro rápido la categoría se toca decenas de veces y el cambio de color seleccionado debe seguir instantáneo. Solo los chips de «Más» (`.tone-options .chip`) quedan incluidos, porque ahí el toque es ocasional y el cambio de franja es el protagonista.
- Do NOT tocar el octágono de Inicio (`.page--home .summary-available::before`, línea 117): su tinte al 12–14 % de opacidad hace el salto imperceptible y `DESIGN.md` §3 lo quiere estático.
- Do NOT tocar `.pomodoro-hero__cycle-dot` (`:204`), `.task-item__checkbox` (`:225`) ni `.task-item` (`:222`): ya transicionan `background-color`/`border-color` en 150 ms; repetirlo cubriría dos veces el mismo cambio.
- Do NOT añadir transición a las prioridades (`:231-233`, colores fijos que no dependen del tono) ni a `accent-color` del checkbox nativo de ajustes (`:211`).
- Do NOT usar `transition: all` ni transiciones sobre `*`. Do NOT cambiar ningún valor de color (`--accent*`, `#f2c879`, `--color-expense`): solo se anima el cambio entre ellos.
- Sin dependencias nuevas.

## Verification

- **Mechanical**: `npm run build`, `npm run lint`, `npm run test` sin errores.
- **Feel check**:
  - En «Más», tocar cada franja (Automático/Mañana/Tarde/Atardecer/Noche): botón primario del resto de pantallas, FAB y el propio chip cambian fundiendo el color en ~200 ms, sin parpadeo ni salto.
  - Dejar la app abierta al cruzar una frontera horaria (o volver del fondo justo tras cruzarla): el acento se funde, no salta.
  - En el registro rápido, tocar chips de categoría: el seleccionado cambia **al instante**, igual que antes (verifica que no se contaminó `.chip` general).
  - En Presupuesto, registrar gastos hasta cruzar el 80 % y el límite: la barra crece y vira a ámbar/rojo fundiendo el color, no de golpe.
  - En «To do», cambiar la franja desde «Más» y volver: el punto de estado, el distintivo «Actual», el contador «N pomodoros» y el icono «Foco del día» funden su color. Al iniciar un foco, el punto pasa a acento en 150 ms y se queda quieto (sin pulso mientras corre).
- **Done when**: build/lint/test en verde; los cambios de franja y de estado de presupuesto se funden en 200 ms y los chips del registro rápido siguen instantáneos.
