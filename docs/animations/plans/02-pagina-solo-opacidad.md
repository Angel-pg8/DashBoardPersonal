# 02 — Quitar el desplazamiento de la entrada de página

- **Status**: TODO
- **Commit**: 4a94681
- **Severity**: HIGH
- **Category**: 1. Purpose & frequency (animación con desplazamiento en la navegación principal)
- **Estimated scope**: 1 archivo (`src/styles/index.css`), 2 líneas

## Problem

Cada cambio de pestaña de la navegación inferior (Inicio ↔ Finanzas ↔ To do ↔ Más) remonta la página y reproduce una entrada de 200 ms con desplazamiento vertical de 8 px. Es la acción más repetida de la app: el contenido de destino «sube» un instante en cada toque antes de poder leerse.

```css
/* src/styles/index.css:40,259 — current */
.page { animation: page-enter 200ms var(--ease-out); }
@keyframes page-enter { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
```

## Target

Entrada de pantalla solo con opacidad, más corta (150 ms, el mínimo del rango que `DESIGN.md` §7 permite para entradas de pantalla), sin desplazamiento:

```css
.page { animation: page-fade 150ms var(--ease-out); }
@keyframes page-fade { from { opacity: 0; } }
```

## Repo conventions to follow

- El token `--ease-out: cubic-bezier(0.16, 1, 0.3, 1)` vive en `src/styles/index.css:15`; se reutiliza tal cual.
- Los `@keyframes` están agrupados en `index.css:257-261`; sustituir `page-enter` ahí mismo, no crear un bloque nuevo.
- `DESIGN.md` §7 decide que las entradas de pantalla son el motion principal (150–250 ms): por eso se conserva una entrada, pero solo-opacidad. No se elimina del todo y no se toca ese documento.

## Steps

1. En `src/styles/index.css:40`, sustituir la regla `.page` por: `.page { animation: page-fade 150ms var(--ease-out); }`
2. En `src/styles/index.css:259`, sustituir `@keyframes page-enter` por: `@keyframes page-fade { from { opacity: 0; } }`
3. Buscar `page-enter` en todo el repo (`grep -r "page-enter" src index.html`) y confirmar que no quedan referencias. Si apareciera alguna fuera de esas dos líneas, parar y reportar en vez de improvisar.

## Boundaries

- Do NOT tocar las pestañas internas de Finanzas (`FinPage` cambia de sección sin remontar `.page`): deben seguir instantáneas.
- Do NOT añadir stagger, slides laterales ni ninguna otra entrada secundaria.
- Do NOT añadir ninguna entrada al montar el Pomodoro ni la lista de «To do» (sin stagger ni cascada): la pantalla se usa a diario y el temporizador no debe moverse al entrar.
- Do NOT tocar `src/lib/splash.ts` ni `index.html` (el fade de la splash es otro sistema, Plan 04).
- Sin dependencias nuevas.

## Verification

- **Mechanical**: `npm run build`, `npm run lint`, `npm run test` sin errores.
- **Feel check**: en el iPhone, alternar Inicio → Finanzas → Más → Inicio unas diez veces seguidas:
  - La pantalla de destino no se desplaza; solo hay un fundido muy breve (150 ms) que evita el corte duro.
  - Spam de toques en la barra inferior: ninguna pantalla «rebota» ni se retrasa al mostrar su título.
  - Entrar a «To do» unas diez veces: el título no sube; el reloj del Pomodoro no salta de ancho entre segundos (`tabular-nums`, `index.css:189`) y nada aparece en cascada.
  - En DevTools (Animations al 10 %) confirmar que `page-fade` solo anima `opacity`.
  - Con «Reducir movimiento»: sin fundido perceptible (ya lo fuerza el bloque global de la línea 265 hasta que llegue el Plan 04).
- **Done when**: build/lint/test en verde; la navegación se siente inmediata y `page-enter` ya no existe en el repo.
