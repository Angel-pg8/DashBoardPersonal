# 06 — Dar salida al toast

- **Status**: TODO
- **Commit**: 4a94681
- **Severity**: MEDIUM
- **Category**: 4. Interruptibility / missed opportunity (desaparición sin puente)
- **Estimated scope**: 2 archivos (`src/components/ui/Toast.tsx`, `src/styles/index.css`), ~12 líneas

## Problem

El toast con «Deshacer» entra desde abajo con una animación de 200 ms, pero al cumplirse los ~6 s (o al pulsar `×`) el componente se desmonta a opacidad plena: desaparece de golpe sin salir por el mismo borde por el que entró. Es el aviso que confirma cada gasto guardado; el corte seco es justo lo contrario de la confirmación tranquila que debería dar.

```tsx
// src/components/ui/Toast.tsx:19-27,33-37 — current
  useEffect(() => {
    if (paused) return
    startedRef.current = Date.now()
    const timer = window.setTimeout(() => dismissRef.current(), remainingRef.current)
    return () => {
      window.clearTimeout(timer)
      remainingRef.current = remainingToastMs(remainingRef.current, startedRef.current, Date.now())
    }
  }, [paused])
  // …
  return (
    <div className={`toast${paused ? ' toast--paused' : ''}`} role="status"
      onPointerDown={pause} onPointerUp={resume} onPointerCancel={resume} onPointerLeave={resume}>
      <span>{message}</span>
      {actionLabel && onAction && <button type="button" onClick={onAction}>{actionLabel}</button>}
      <button type="button" aria-label="Cerrar aviso" onClick={onDismiss}>×</button>
```

```css
/* src/styles/index.css:252,257 — current */
.toast { position: fixed; z-index: 30; right: 1rem; bottom: calc(5.4rem + env(safe-area-inset-bottom)); left: 1rem; display: flex; align-items: center; justify-content: space-between; gap: .75rem; padding: .8rem 1rem; border: 1px solid var(--color-line); border-radius: 10px; color: var(--color-soft); background: var(--color-graphite); font-size: .875rem; overflow: hidden; animation: toast-in 200ms var(--ease-out); }
@keyframes toast-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
```

## Target

Estado interno `leaving`: el cierre automático y la `×` funden el toast hacia abajo en 150 ms antes de desmontarlo. «Deshacer» ejecuta su acción al instante, sin esperar a la salida.

```tsx
/* Toast.tsx — target pieces */
  const [leaving, setLeaving] = useState(false)
  const leaveTimer = useRef<number | null>(null)

  useEffect(() => () => {
    if (leaveTimer.current !== null) window.clearTimeout(leaveTimer.current)
  }, [])

  const dismiss = (): void => {
    if (leaveTimer.current !== null) return
    setLeaving(true)
    leaveTimer.current = window.setTimeout(() => dismissRef.current(), 150)
  }
```

```css
/* index.css — target additions */
.toast { /* …igual… */ transition: opacity 150ms var(--ease-out), transform 150ms var(--ease-out); }
.toast--leaving { opacity: 0; transform: translateY(8px); }
```

## Repo conventions to follow

- Mismo patrón de salida que el sheet (estado `closing` + temporizador en `src/components/ui/Sheet.tsx:20,61-71`): clase modificadora + `setTimeout` para desmontar al terminar la transición.
- El componente ya usa refs para callbacks estables (`dismissRef`, `Toast.tsx:16-17`) para no meter `onDismiss` en las dependencias del efecto: reutilizar ese ref, no añadir dependencias al `useEffect` existente.
- Duración y easing del token del proyecto: 150 ms `var(--ease-out)` (`index.css:15`), solo `transform`/`opacity` (`DESIGN.md` §7).

## Steps

1. `src/components/ui/Toast.tsx`: junto a los demás hooks (líneas 12-17), añadir `const [leaving, setLeaving] = useState(false)` y `const leaveTimer = useRef<number | null>(null)`, más un `useEffect` de limpieza que cancele `leaveTimer` al desmontar.
2. Añadir la función `dismiss` del Target (guarda contra doble llamada mediante `leaveTimer.current !== null`).
3. En el efecto del temporizador (línea 22), sustituir `window.setTimeout(() => dismissRef.current(), remainingRef.current)` por una llamada a `dismiss()` con el mismo `remainingRef.current`: el callback pasa a ser `() => dismiss()` y la limpieza al pausar sigue calculando `remainingRef` igual que hoy. No cambiar `TOAST_DURATION_MS` (`src/lib/toast.ts:2`, 6000) ni la pausa al tocar y reanudar.
4. En el render: la clase pasa a `` `toast${paused ? ' toast--paused' : ''}${leaving ? ' toast--leaving' : ''}` `` y el botón `×` (línea 37) cambia `onClick={onDismiss}` por `onClick={dismiss}`. El botón de acción (línea 36, «Deshacer») **no se toca**: sigue llamando a `onAction` al instante.
5. `src/styles/index.css:252`: añadir a `.toast` la transición `transition: opacity 150ms var(--ease-out), transform 150ms var(--ease-out);` (sin quitar la animación de entrada).
6. Añadir tras la regla `.toast--paused .toast__progress` (línea 256): `.toast--leaving { opacity: 0; transform: translateY(8px); }`
7. Reduced-motion: dentro del bloque `@media (prefers-reduced-motion: reduce)` existente (`index.css:265`), añadir `.toast { transition: opacity 150ms var(--ease-out); }` y `.toast--leaving { transform: none; }` para que la salida sea solo fundido. Si el Plan 04 ya se ejecutó, su bloque ya incluye `.toast` en `animation: none` pero no esta transición: en ese caso añadir solo estas dos reglas al bloque del Plan 04, sin duplicar el resto.

## Boundaries

- Do NOT retrasar «Deshacer»: `onAction` se ejecuta en el clic, sin pasar por `leaving` (el padre desmonta el toast al completar la acción; si el desmontaje llega antes de los 150 ms, la salida simplemente se corta, y eso es correcto para una acción del usuario).
- Do NOT tocar la pausa al mantener pulsado (`pause`/`resume`, líneas 29-34) ni la barra de progreso de 6 s (`index.css:255-258`): al pausar, la salida no debe dispararse.
- Do NOT cambiar cómo se reemplaza un toast por otro (`key={toast.id}` en `FinancePage.tsx:86`): un toast nuevo sigue reemplazando al anterior al instante (guardar varios gastos seguidos no debe acumular salidas).
- El toast solo se usa en Finanzas (`FinancePage.tsx:86`); «To do» no muestra toast (borrar tarea usa `window.confirm` nativo y marcar no avisa). No extender este plan a tareas.
- Sin dependencias nuevas.

## Verification

- **Mechanical**: `npm run build`, `npm run lint`, `npm run test` sin errores.
- **Feel check**: en Finanzas, guardar un gasto y observar:
  - A los ~6 s el toast se funde hacia abajo en 150 ms en vez de desaparecer de golpe; la barra de progreso llega a cero en sincronía.
  - Pulsar `×`: misma salida suave. Pulsar «Deshacer»: la acción se ejecuta al momento, sin esperar 150 ms.
  - Mantener el toast pulsado a punto de expirar y soltar: no sale hasta cumplir el tiempo que quedaba, y entonces sale suave.
  - Guardar otro gasto enseguida («Guardar y añadir otro»): el toast anterior se reemplaza sin dejar fantasmas ni parpadeos.
  - Con «Reducir movimiento»: la salida es solo fundido, sin bajar.
- **Done when**: build/lint/test en verde; el toast sale por el mismo borde por el que entró en cierre automático y con `×`, y «Deshacer» sigue siendo inmediato.
