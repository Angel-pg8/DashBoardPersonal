# 01 — Unificar el feedback de presión y dar entrada al FAB

- **Status**: TODO
- **Commit**: e5662b0
- **Severity**: MEDIUM
- **Category**: 3. Physicality & origin (feedback de presión inconsistente)
- **Estimated scope**: 1 archivo (`src/styles/index.css`), ~6 líneas

## Problem

Al pulsar, varios controles se desplazan con `translateY(1px) scale(.98)`, pero no todos transicionan: el botón principal suaviza el movimiento en 150 ms mientras que el botón de icono (la `×` que cierra el sheet) y los chips (categoría, tipo, fecha en el registro rápido) saltan de golpe. Además, el FAB `+` aparece y desaparece sin ninguna entrada al navegar a «Más» y volver.

```css
/* src/styles/index.css:45-46,52,62,88 — current */
.button { min-height: 44px; border: 1px solid transparent; border-radius: 10px; padding: .65rem 1rem; font-weight: 700; transition: transform 150ms var(--ease-out), opacity 150ms var(--ease-out); }
.button:not(:disabled):active, .icon-button:not(:disabled):active, .chip:not(:disabled):active, .nav-item:active, .fab:active { transform: translateY(1px) scale(.98); }
.icon-button { display: inline-grid; place-items: center; width: 44px; height: 44px; padding: 0; border: 1px solid var(--color-line); border-radius: 10px; color: var(--color-soft); background: var(--color-lead); font-size: 1.4rem; line-height: 1; }
.chip { min-height: 44px; border: 1px solid var(--color-line); border-radius: 999px; padding: .5rem .875rem; color: var(--color-soft); background: var(--color-charcoal); font-size: .875rem; }
.fab { position: fixed; z-index: 15; right: max(1rem, env(safe-area-inset-right)); bottom: calc(5.75rem + env(safe-area-inset-bottom)); display: grid; place-items: center; width: 56px; height: 56px; border: 0; border-radius: 999px; color: var(--color-black); background: var(--accent); transition: transform 150ms var(--ease-out), opacity 150ms var(--ease-out); }
```

## Target

Misma transición que `.button` en `.icon-button` y `.chip` (solo `transform`/`opacity`: el cambio de color del chip seleccionado sigue instantáneo a propósito) y entrada única del FAB al montar:

```css
.icon-button { /* …igual… */ transition: transform 150ms var(--ease-out), opacity 150ms var(--ease-out); }
.chip { /* …igual… */ transition: transform 150ms var(--ease-out), opacity 150ms var(--ease-out); }
.fab { /* …igual… */ animation: fab-in 150ms var(--ease-out); }
@keyframes fab-in { from { opacity: 0; transform: scale(0.92); } to { opacity: 1; transform: scale(1); } }
```

## Repo conventions to follow

- La transición ejemplar es la de `.button` en `src/styles/index.css:45`: `transition: transform 150ms var(--ease-out), opacity 150ms var(--ease-out)`. Copiarla tal cual, sin inventar duraciones.
- El easing es siempre el token `--ease-out` (`index.css:15`). Nunca escribir el `cubic-bezier` a mano en este archivo.
- Los `@keyframes` viven juntos al final del bloque de componentes (`index.css:188-192`); añadir `fab-in` ahí.

## Steps

1. En `src/styles/index.css:52`, añadir a la regla `.icon-button` (antes de la llave de cierre): `transition: transform 150ms var(--ease-out), opacity 150ms var(--ease-out);`
2. En `src/styles/index.css:62`, añadir a la regla `.chip`: `transition: transform 150ms var(--ease-out), opacity 150ms var(--ease-out);` No añadir `background-color`/`color`: el chip seleccionado debe seguir cambiando al instante.
3. En `src/styles/index.css:88`, añadir a la regla `.fab`: `animation: fab-in 150ms var(--ease-out);`
4. Junto a los demás `@keyframes` (`index.css:188-192`), añadir: `@keyframes fab-in { from { opacity: 0; transform: scale(0.92); } to { opacity: 1; transform: scale(1); } }`
5. Dentro del bloque `@media (prefers-reduced-motion: reduce)` existente (`index.css:196`), añadir la regla `.fab { animation: none; }` para que la entrada no se mueva con movimiento reducido. Si el Plan 04 ya se ejecutó, este paso ya está cubierto: no duplicar.

## Boundaries

- Do NOT tocar `.tabs__tab` (`index.css:65`): las pestañas de Finanzas son cambio rápido y deben seguir instantáneas, sin transición ni escala.
- Do NOT cambiar el selector `:active` de la línea 46 ni el valor `scale(.98)`.
- Do NOT añadir reglas `:hover` (la app no tiene hover; en táctil quedaría pegado tras el tap).
- Do NOT tocar los colores ni el token `--ease-out`. Sin dependencias nuevas: CSS puro.

## Verification

- **Mechanical**: `npm run build`, `npm run lint`, `npm run test` sin errores (salida esperada: build limpio con el service worker actualizado).
- **Feel check**: en el iPhone (o preview a 390 px), pulsar repetidamente un chip de categoría dentro del sheet de registro, la `×` de cerrar el sheet y el FAB `+`:
  - El chip y la `×` se hunden suave en ~150 ms igual que el botón «Guardar gasto», sin salto seco.
  - Al ir a «Más» y volver a Inicio, el FAB entra fundido/escalando una sola vez en 150 ms; al pasar de Inicio a Finanzas **no** se repite (no se remonta).
  - En DevTools (panel Animations, reproducción al 10 %) confirmar que `fab-in` es solo `opacity`/`transform`.
  - Con «Reducir movimiento» activado en iOS, el FAB aparece sin animación y la presión se sigue notando.
- **Done when**: build/lint/test en verde y los tres controles (botón, icono, chip) responden al pulso con la misma suavidad; el FAB entra una sola vez al volver desde «Más».
