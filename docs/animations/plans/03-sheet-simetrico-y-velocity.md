# 03 — Sheet: entrada y salida simétricas e interrumpibles, cierre por velocidad

- **Status**: DONE
- **Commit**: 4a94681
- **Severity**: HIGH
- **Category**: 4. Interruptibility (+ 3. Physicality & origin)
- **Estimated scope**: 3 archivos (`src/styles/index.css`, `src/components/ui/Sheet.tsx`, `src/lib/sheet.ts`) + pruebas en `src/lib/sheet.test.ts`

## Problem

El sheet de registro rápido entra con keyframes de solo 24 px en 220 ms pero sale recorriendo el 100 % de su altura en 200 ms: caminos distintos, y la entrada ni siquiera se puede interrumpir (si agarras la muesca justo al abrir, el dedo no mueve el sheet hasta que terminan los keyframes, porque las animaciones CSS ganan al estilo inline). El fondo, además, cierra en 150 ms mientras el panel tarda 200 ms. Y el arrastre para cerrar solo mira la distancia (`lib/sheet.ts:14-18`): un flick rápido y corto hacia abajo no cierra aunque el gesto sea claramente de despedida.

```css
/* src/styles/index.css:71-76,260-261 — current */
.sheet-backdrop { position: fixed; inset: 0; z-index: 20; display: grid; align-items: end; background: rgb(0 0 0 / .56); animation: fade-in 150ms var(--ease-out); }
.sheet { width: 100%; max-height: min(82dvh, 640px); overflow-y: auto; overscroll-behavior: contain; border: 1px solid var(--color-line); border-bottom: 0; border-radius: 18px 18px 0 0; padding: .65rem 1.25rem calc(1.5rem + env(safe-area-inset-bottom)); background: var(--color-charcoal); animation: sheet-up 220ms var(--ease-out); transition: transform 200ms var(--ease-out), opacity 200ms var(--ease-out); }
.sheet--closing { opacity: 0; transform: translateY(100%); }
.sheet-backdrop--closing { opacity: 0; transition: opacity 150ms var(--ease-out); }
@keyframes sheet-up { from { opacity: 0; transform: translateY(24px); } to { opacity: 1; transform: translateY(0); } }
@keyframes fade-in { from { opacity: 0; } to { opacity: 1; } }
```

```ts
// src/lib/sheet.ts:14-18 — current
export function resolveSheetDrag(deltaYPx: number, moved: boolean, thresholdPx: number): SheetDragResult {
  if (!moved) return 'tap'
  if (deltaYPx >= thresholdPx) return 'close'
  return 'revert'
}
```

## Target

Entrada y salida por **transición** (interrumpible) recorriendo el mismo camino desde el borde inferior, 250 ms en ambos sentidos, backdrop sincronizado a 250 ms, y cierre también por velocidad de bajada > 0,11 px/ms:

```css
.sheet-backdrop { /* …igual… sin animation */ transition: opacity 250ms var(--ease-out); }
.sheet { /* …igual… sin animation */ transition: transform 250ms var(--ease-out), opacity 250ms var(--ease-out); }
.sheet--closing { opacity: 0; transform: translateY(100%); } /* sin cambios */
.sheet-backdrop--closing { opacity: 0; } /* hereda la transición de .sheet-backdrop */

@starting-style {
  .sheet { opacity: 0; transform: translateY(100%); }
  .sheet-backdrop { opacity: 0; }
}
```

```ts
// src/lib/sheet.ts — target
export const SHEET_FLICK_VELOCITY_PX_PER_MS = 0.11

export function resolveSheetDrag(deltaYPx: number, moved: boolean, thresholdPx: number, velocityPxPerMs = 0): SheetDragResult {
  if (!moved) return 'tap'
  if (deltaYPx >= thresholdPx || (deltaYPx > 0 && velocityPxPerMs > SHEET_FLICK_VELOCITY_PX_PER_MS)) return 'close'
  return 'revert'
}
```

## Repo conventions to follow

- La lógica de gestos vive en funciones puras con pruebas en `src/lib/` (`sheet.ts` + `sheet.test.ts`, mismo patrón que `toast.ts`/`tone.ts`): la velocidad se calcula en `Sheet.tsx` pero la *decisión* se queda en `resolveSheetDrag`, reutilizando el parámetro opcional para no romper las llamadas actuales de las pruebas.
- Duración 250 ms con el token `--ease-out` (`index.css:15`): es el techo del rango 150–250 ms de `DESIGN.md` §7 para sheets; no introducir la curva `--ease-drawer` de la skill porque `DESIGN.md` manda `--ease-out`.
- Los temporizadores de cierre en `Sheet.tsx:4-5` deben valer lo mismo que la transición CSS (hoy 200/200; pasan a 250/250).

## Steps

1. `src/lib/sheet.ts`: añadir la constante `SHEET_FLICK_VELOCITY_PX_PER_MS = 0.11` y el cuarto parámetro `velocityPxPerMs = 0` a `resolveSheetDrag`, con la lógica exacta del Target.
2. `src/lib/sheet.test.ts`: añadir casos: `resolveSheetDrag(40, true, 90, 0.5)` → `'close'`; `resolveSheetDrag(40, true, 90, 0.05)` → `'revert'`; `resolveSheetDrag(-10, true, 90, 0.5)` → `'revert'` (un flick hacia arriba nunca cierra). Los casos actuales de 3 argumentos deben seguir verdes sin tocarlos.
3. `src/styles/index.css:71`: quitar `animation: fade-in 150ms var(--ease-out);` de `.sheet-backdrop` y añadir `transition: opacity 250ms var(--ease-out);`
4. `src/styles/index.css:72`: quitar `animation: sheet-up 220ms var(--ease-out);` de `.sheet` y cambiar su transición a `transition: transform 250ms var(--ease-out), opacity 250ms var(--ease-out);`
5. `src/styles/index.css:76`: sustituir `.sheet-backdrop--closing { opacity: 0; transition: opacity 150ms var(--ease-out); }` por `.sheet-backdrop--closing { opacity: 0; }`
6. Añadir el bloque `@starting-style` del Target justo después de la regla `.sheet-backdrop--closing` (línea 76). Borrar `@keyframes sheet-up` (línea 260) y `@keyframes fade-in` (línea 261) **solo si** `grep -r "sheet-up\|fade-in" src index.html` confirma que no quedan referencias.
7. `src/components/ui/Sheet.tsx`: `closeAnimationMs` y `releaseAnimationMs` (líneas 4-5) pasan de 200 a 250. Añadir refs de velocidad junto a las demás refs de arrastre (líneas 22-25): `const dragLast = useRef<{ y: number; t: number } | null>(null)` y `const dragVelocity = useRef(0)`. En `onHandlePointerDown` (líneas 73-80): `dragLast.current = { y: event.clientY, t: event.timeStamp }; dragVelocity.current = 0`. En `onHandlePointerMove` (82-87), antes de `setDrag`: si `dragLast.current` existe y `event.timeStamp > dragLast.current.t`, calcular `const inst = (event.clientY - dragLast.current.y) / (event.timeStamp - dragLast.current.t)` y suavizar con `dragVelocity.current = dragVelocity.current * 0.7 + inst * 0.3`; actualizar `dragLast.current = { y: event.clientY, t: event.timeStamp }`. En `onHandlePointerUp` (95-103): pasar la velocidad como cuarto argumento, `resolveSheetDrag(y, dragMoved.current, threshold, dragVelocity.current)`, y limpiar `dragLast.current = null` al soltar (también en `onHandlePointerCancel`).
8. Reduced-motion: añadir dentro del bloque `@media (prefers-reduced-motion: reduce)` existente (`index.css:265`) las reglas `.sheet { transition: opacity 150ms var(--ease-out); }` y `.sheet--closing { transform: none; }` para que bajo movimiento reducido la salida sea fundido, no desplazamiento. Si el Plan 04 ya se ejecutó, su bloque ya lo cubre: no duplicar.

## Boundaries

- Do NOT cambiar el clamp del arrastre (`Math.max(0, y)` en `Sheet.tsx:86,97`): arrastrar hacia arriba sigue sin mover el sheet (decisión deliberada; sin rubber-band en esta sesión).
- Do NOT tocar el umbral de distancia (`sheetDragThreshold`, `lib/sheet.ts:4-7`) ni el truco de bloquear el scroll del fondo (`Sheet.tsx:28-55`).
- Do NOT añadir springs, `requestAnimationFrame` ni dependencias: solo la transición CSS y el cálculo de velocidad en los eventos de puntero existentes.
- Do NOT tocar el contenido de ningún sheet que usa el componente compartido — registro rápido, cuenta, presupuesto, movimiento, `TaskSheet` (`src/features/tasks/TaskSheet.tsx:116`) y `PomodoroSettingsSheet` (`src/features/tasks/PomodoroSettingsSheet.tsx:48`): el cambio es de `Sheet` y les beneficia sin tocarlos; verifícalos en el feel-check.
- Si el iPhone de prueba no soporta `@starting-style` (Safari < 17.4): parar y reportar, no improvisar un fallback con keyframes (reintroduciría la entrada no interrumpible).

## Verification

- **Mechanical**: `npm run test` (incluye los casos nuevos de `sheet.test.ts`), `npm run lint`, `npm run build` sin errores.
- **Feel check** (iPhone real, es un gesto): abrir el registro rápido con `+`, el sheet de tarea con «Nueva tarea» (`TaskSheet`) y el de ajustes con el engranaje del Pomodoro (`PomodoroSettingsSheet`), y agarrar la muesca **durante** la entrada en los tres: el sheet sigue al dedo desde el primer momento. Cerrar con la `×`, tocando el fondo y arrastrando: la salida recorre el mismo camino que la entrada y el fondo se funde al mismo ritmo (nada desaparece 50 ms antes). Flick rápido de ~30–40 px: debe cerrar; arrastre lento de 40 px soltando quieto: debe volver a su sitio; arrastrar 100 px lento: cierra por distancia como siempre. Cerrar con datos escritos sigue pidiendo confirmación y no los pierde. En el sheet de tarea, el auto-focus del título a los 50 ms (`TaskSheet.tsx:81-84`) no debe cortar la entrada ni provocar un salto del teclado; si en el iPhone se nota, parar y reportar (no improvisar). Mientras el Pomodoro corre, abrir y cerrar sus ajustes no altera los dígitos: el sheet es lo único que se mueve.
- **Done when**: test/lint/build en verde; entrada interrumpible al tacto, salida simétrica cronometrada con el backdrop, y el flick rápido cierra mientras el arrastre corto y lento revierte.
