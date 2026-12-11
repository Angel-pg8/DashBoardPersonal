# 07 — Baseline móvil nativo (tap highlight, touch-action, overscroll, selección)

- **Status**: TODO
- **Commit**: 4a94681
- **Severity**: LOW (para la sensación de animación) / MEDIUM (para la sensación nativa en iPhone)
- **Category**: Capa móvil (mobile-native) — detección hecha en `docs/animations/AUDIT.md` §Capa móvil nativa; este plan ejecuta los arreglos en una sesión futura
- **Estimated scope**: 1 archivo (`src/styles/index.css`), ~9 líneas

## Problem

La app ya hace bien lo estructural (`100dvh`, inputs a 16 px, `viewport-fit=cover`), pero le faltan las líneas de baseline que separan «una web en el móvil» de «una app instalada»: desde el merge de Tareas + Pomodoro hay tres `:hover` de color sin gatear (`.pomodoro-hero__task-detach:hover`, `.task-item__action-btn:hover` y su variante de borrar, `index.css:200,239-240`) que en táctil pueden quedar pegados tras el tap y parecer un estado activo; el flash gris de tap solo está apagado en `button, input` (los `<select>` de los formularios quedan fuera), no hay `touch-action: manipulation` (riesgo de retardo de doble-tap en iOS antiguos), nada evita que se seleccione el texto de un botón al mantener pulsado, la página permite pull-to-refresh/rubber-band pese a ser una app con scroll propio, y el toast usa márgenes laterales fijos de 1rem que en landscape quedan bajo el inset del notch.

```css
/* src/styles/index.css:19,26-27,31,252 — current */
:root { font-family: var(--font-sans); color: var(--color-soft); background: var(--color-black); font-synthesis: none; }
html { min-height: 100%; background: var(--color-black); }
body { min-width: 320px; min-height: 100dvh; margin: 0; background: linear-gradient(155deg, var(--color-black), var(--color-charcoal), var(--color-black)); }
button, input { -webkit-tap-highlight-color: transparent; }
.toast { position: fixed; z-index: 30; right: 1rem; bottom: calc(5.4rem + env(safe-area-inset-bottom)); left: 1rem; /* … */ }
```

## Target

Cuatro reglas de una línea, todas en `src/styles/index.css`:

```css
:root { /* …igual… */ -webkit-tap-highlight-color: transparent; }
html { /* …igual… */ overscroll-behavior: none; }
body { /* …igual… */ overscroll-behavior: none; }
button, a, [role="button"] { touch-action: manipulation; }
button, [role="button"], .sheet__handle { user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
.toast { /* …igual… */ right: max(1rem, env(safe-area-inset-right)); left: max(1rem, env(safe-area-inset-left)); }
@media (hover: hover) and (pointer: fine) {
  .pomodoro-hero__task-detach:hover { color: var(--color-soft); }
  .task-item__action-btn:hover { color: var(--color-soft); }
  .task-item__action-btn--delete:hover { color: var(--color-expense); }
}
```

## Repo conventions to follow

- Todo el CSS vive en `src/styles/index.css` y el reset global está en sus primeras líneas (19-33): los arreglos van ahí, junto a sus equivalentes actuales, sin crear archivos nuevos.
- El patrón `max(1rem, env(safe-area-inset-*))` ya se usa en `.bottom-nav` (`index.css:79`) y en `.fab` (`:88`): copiar ese formato exacto para el toast.
- El sheet ya lleva `overscroll-behavior: contain` (`index.css:72`) con su fondo bloqueado por JS (`Sheet.tsx:28-55`): el `none` de `html`/`body` no lo sustituye, solo evita el gesto del documento cuando el sheet está cerrado.

## Steps

1. `src/styles/index.css:19`: añadir `-webkit-tap-highlight-color: transparent;` a la regla `:root`.
2. `src/styles/index.css:31`: eliminar la regla `button, input { -webkit-tap-highlight-color: transparent; }` (queda cubierta por el paso 1, incluidos los `<select>`). La mención redundante en `.nav-item` (línea 80) se deja como está.
3. `src/styles/index.css:26` (`html`) y `:27` (`body`): añadir `overscroll-behavior: none;` a cada regla.
4. Tras la regla de foco visible (`index.css:32`), añadir: `button, a, [role="button"] { touch-action: manipulation; }` y `button, [role="button"], .sheet__handle { user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }`
5. `src/styles/index.css:252` (`.toast`): sustituir `right: 1rem;` por `right: max(1rem, env(safe-area-inset-right));` y `left: 1rem;` por `left: max(1rem, env(safe-area-inset-left));`. No tocar el `bottom` (en ≤1023px ya lo redefine la línea 264).
6. `src/styles/index.css:200,239-240`: envolver las tres reglas `:hover` existentes en `@media (hover: hover) and (pointer: fine) { … }`, sin cambiar sus colores. No añadir ningún `:hover` nuevo fuera de ese bloque.

## Boundaries

- Do NOT poner `user-select: none` en `body` ni en texto de contenido (importes, notas, errores): solo en controles (botones, roles de botón y la muesca del sheet). El texto de los botones ya queda cubierto por ser hijo de `<button>`.
- Do NOT aplicar `touch-action: manipulation` a `.sheet__handle`: conserva su `touch-action: none` de la línea 73, porque ese gesto (arrastre de cierre) necesita gobernar todos los ejes. La regla nueva no lo incluye.
- Do NOT añadir ningún `:hover` fuera del bloque gateado del paso 6 ni cambiar los colores de los tres existentes: al terminar, `grep ":hover" src/styles/index.css` solo debe mostrar esas tres reglas dentro de `@media (hover: hover) and (pointer: fine)`.
- Do NOT añadir `maximum-scale`/`user-scalable=no` al viewport: el zoom al enfocar ya está resuelto con inputs a 16 px (`index.css:59`).
- Sin dependencias nuevas. Este plan es independiente de los demás y puede ejecutarse en cualquier orden.

## Verification

- **Mechanical**: `npm run build`, `npm run lint`, `npm run test` sin errores. Confirmar por grep que los únicos `:hover` son los tres gateados del paso 6 y que no apareció ningún `100vh` nuevo.
- **Feel check** (iPhone real obligatorio; el emulador no reproduce nada de esto):
  - Tocar un `<select>` (cuenta, mes): sin flash gris.
  - Tocar llama, lápiz, borrar y «Desvincular» en «To do»: ningún color de hover queda pegado tras el tap; en escritorio con ratón fino, el hover de esos controles sí responde.
  - Mantener pulsado un chip y la etiqueta de la barra inferior: no se selecciona texto ni aparece el callout de iOS.
  - Arrastrar hacia abajo desde el principio de una lista larga en Inicio/Finanzas: sin pull-to-refresh ni rubber-band de página; dentro del sheet abierto el scroll sigue contenido como antes.
  - Girar a landscape y guardar un gasto: el toast respeta el borde del notch.
  - Abrir el teclado numérico en el registro rápido: sin zoom ni salto extraño del layout (esto se confirma en hardware y se anota en `HANDOFF.md`).
- **Done when**: build/lint/test en verde y las cinco comprobaciones en hardware pasan; lo que solo se haya podido verificar en escritorio se deja explícitamente anotado como pendiente en el iPhone.
