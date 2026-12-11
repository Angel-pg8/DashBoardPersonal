# 04 — Reduced-motion por superficie y limpieza de la splash

- **Status**: TODO
- **Commit**: 4a94681
- **Severity**: MEDIUM
- **Category**: 6. Accessibility
- **Estimated scope**: 3 archivos (`src/styles/index.css` línea 265, `index.html` líneas 37 y 55-57, `src/features/tasks/PomodoroTimer.tsx` líneas 247 y 255)

## Problem

El bloque `prefers-reduced-motion` actual es un martillo global: fuerza duración de 1 ms en **todo**, incluido el feedback de opacidad/color que debería permanecer (qué botón se pulsó, qué pestaña quedó activa). La splash, escrita aparte en `index.html`, hace lo contrario: conserva su fade de 250 ms. Mismo ajuste del sistema, dos comportamientos distintos. La splash además lleva un `will-change` permanente y una transición repetida dentro de su propio bloque reducido.

Dos superficies de «To do» quedan fuera si el bloque no las lista: el reloj del Pomodoro vive en un `aria-live="polite"` cuyos dígitos cambian cada segundo (`PomodoroTimer.tsx:247`, intervalo en `:87-99`) — con lector de pantalla, cada segundo sería un anuncio — y las transiciones de solo color/`transform` de filas y puntos de ciclo (`index.css:204,222,225,238`, más la presión del Plan 08) escaparían del bloque reducido si no se nombran.

```css
/* src/styles/index.css:265 — current */
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { scroll-behavior: auto !important; animation-duration: 1ms !important; animation-iteration-count: 1 !important; transition-duration: 1ms !important; } .toast__progress { animation: none !important; } }
```

```css
/* index.html:36-37,49-58 — current */
      .splash-logo {
        width: 64px;
        height: 64px;
        display: block;
        animation: splash-pulse 1.4s ease-in-out infinite alternate;
        will-change: transform, opacity;
      }
      @media (prefers-reduced-motion: reduce) {
        .splash-logo {
          animation: none;
          transform: none;
          opacity: 1;
        }
        #splash {
          transition: opacity 250ms cubic-bezier(0.16, 1, 0.3, 1);
        }
      }
```

## Target

Reducido = sin movimiento, con opacidad: se anulan las animaciones con desplazamiento y se conserva un fundido de estado de 150 ms. En la splash: fuera `will-change` y fuera la transición duplicada (la base de `#splash` en `index.html:29` ya aplica).

```css
/* src/styles/index.css — target (replaces line 196) */
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { scroll-behavior: auto !important; }
  .page, .fab { animation: none !important; }
  .sheet, .sheet-backdrop, .toast { animation: none !important; }
  .sheet { transition: opacity 150ms var(--ease-out); }
  .sheet--closing { transform: none; }
  .button, .icon-button, .chip, .nav-item, .task-item__checkbox, .task-item__action-btn, .pomodoro-hero__task-detach { transition: opacity 150ms var(--ease-out); }
  .button:not(:disabled):active, .icon-button:not(:disabled):active, .chip:not(:disabled):active, .nav-item:active, .fab:active, .task-item__checkbox:active, .task-item__action-btn:active, .pomodoro-hero__task-detach:active { transform: none; opacity: .75; }
  .nav-item__indicator { transition: opacity 150ms var(--ease-out); }
  .budget-progress__fill { transition: none; }
  .toast__progress { animation: none !important; }
}
```

## Repo conventions to follow

- El criterio a unificar es el que ya usa la splash (`index.html:49-58`): quitar el movimiento, conservar el cambio de opacidad. Este plan lo lleva al resto de la app.
- Selectores por superficie, sin `*` con `!important` en duraciones: el único `*` que queda es `scroll-behavior`, como estaba.
- La barra de progreso del toast se sigue quitando (es movimiento `scaleX`); el toast continuará cerrándose solo a los 6 s, sin barra que lo anuncie.
- Las transiciones de solo color de «To do» (puntos de ciclo `index.css:204`, fondo de la fila actual `:222`, borde/fondo del checkbox `:225`) se conservan bajo movimiento reducido tal cual: son color, no movimiento. Solo se anula su `transform` si el Plan 08 ya lo añadió.
- El anuncio del temporizador se mueve, no se quita: fuera el `aria-live` de los dígitos (cambian cada segundo) y dentro el de la etiqueta de estado (cambia solo al actuar o al completar).

## Steps

1. `src/styles/index.css`: sustituir la línea 265 completa por el bloque del Target. Ojo: si los Planes 01, 03 u 08 ya se ejecutaron, sus guardas reducidas (`.fab { animation: none }`, `.sheet--closing { transform: none }`, la presión de filas del 08) quedan **absorbidas** por este bloque — al sustituir, no dejar reglas duplicadas fuera del bloque. Si alguno de esos planes no se ha ejecutado, este bloque ya lo deja cubierto y su paso de reduced-motion se omite al ejecutarlo.
2. `index.html:37`: eliminar la línea `will-change: transform, opacity;` de `.splash-logo`.
3. `index.html:55-57`: eliminar la regla `#splash { transition: … }` dentro del media query de reduced-motion (la base `#splash` ya declara la misma transición en la línea 29).
4. `index.html:29`: añadir encima un comentario corto: `/* cubic-bezier(0.16, 1, 0.3, 1) replica --ease-out de src/styles/index.css:15; mantener sincronizado */` para que un futuro cambio del token no invalide la splash en silencio.
5. `src/features/tasks/PomodoroTimer.tsx:247`: quitar `aria-live="polite"` del `<div className="pomodoro-hero__time">`. En `:255`, añadir `aria-live="polite"` al `<span>{statusLabel}</span>`. No tocar el intervalo de 1 s (`:87-99`), el formato ni `tabular-nums` (`index.css:189`).

## Boundaries

- Do NOT tocar las constantes de la splash en `src/lib/splash.ts` (`SPLASH_MIN_DURATION_MS`, `SPLASH_FADE_DURATION_MS`) ni el pulso `splash-pulse` con movimiento normal activado: sigue paralelo infinito en carga, como se decidió el 23-nov.
- Do NOT cambiar duraciones con movimiento normal (el bloque nuevo solo aplica bajo `prefers-reduced-motion: reduce`).
- Do NOT animar los dígitos del Pomodoro ni añadir barra o pulso de progreso: mientras corre no se mueve nada en pantalla (solo cambia el texto cada segundo, `DESIGN.md` §7). El paso 5 solo mueve el `aria-live`.
- Do NOT reintroducir un `*` universal que fuerce duraciones; si una superficie nueva anima en el futuro, su regla reducida se añade aquí por selector.
- Sin dependencias nuevas.

## Verification

- **Mechanical**: `npm run build`, `npm run lint`, `npm run test` sin errores (las pruebas de `splash.test.ts` fijan los 350/250 ms y deben seguir verdes).
- **Feel check**: activar «Reducir movimiento» en iOS (Ajustes → Accesibilidad → Movimiento) y recorrer la app:
  - La splash no pulsa y sale con fundido limpio; igual en modo avión.
  - Cambiar de pestaña no desplaza nada, pero la píldora indicadora sí se funde para mostrar la pestaña activa.
  - Abrir/cerrar el sheet de registro: fundido sin deslizamiento, y se puede cerrar igual (muesca, fondo, `×`).
  - Al pulsar botones/chips baja la opacidad a `.75` sin encogerse.
  - El toast aparece sin barra de progreso inferior y sigue cerrándose solo a los ~6 s (comportamiento ya documentado).
  - En «To do» con lector de pantalla: los dígitos no se anuncian cada segundo; «Pausado»/«Completado» se anuncian una vez al cambiar la etiqueta de estado. Marcar una tarea baja la opacidad sin encoger la casilla.
  - Repetir sin «Reducir movimiento»: todo vuelve a animarse como antes (este plan no cambia ese camino).
- **Done when**: build/lint/test en verde y, con movimiento reducido, no hay ningún desplazamiento en toda la app pero sí feedback de opacidad en cada acción.
