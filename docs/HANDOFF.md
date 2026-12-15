# Handoff

## Estado actual

- **Cierre de Finanzas F2 completado — IDs fijos, migración v4 y pantalla de Categorías (14-dic)**:
  - `src/db/seed.ts` define `DEFAULT_CATEGORY_SEEDS` (8: 6 de gasto y 2 de ingreso) y `DEFAULT_ACCOUNT_SEEDS` (Efectivo, Banco y Ahorro) con UUID fijos; los sembradores usan esos IDs, así que una base nueva ya nace lista para sincronizar sin duplicados.
  - Dexie sube a `version(4)` con `migrateFixedSeedIds` (`src/db/migrations.ts`): localiza los registros iniciales antiguos por `[kind+name]` (categorías) o `name` (cuentas), copia el registro al ID fijo (si ya existe, conserva el fijo), reescribe `categoryId`, `accountId` y `transferAccountId` de movimientos y `categoryId` de presupuestos, y elimina solo el duplicado antiguo. No toca categorías/cuentas personalizadas ni borra movimientos.
  - Prueba nueva v3→v4 en `src/db/database.test.ts`: comprueba IDs fijos, todas las referencias (gasto, ingreso, transferencia y presupuesto), registros personalizados intactos y conteos sin pérdida. Otra prueba verifica que una base nueva siembra los IDs fijos.
  - Pantalla **Categorías** desde «Más» (ruta interna `categories`; la navegación sigue marcando «Más», sin quinta pestaña): pestañas Gastos/Ingresos, crear, editar nombre y archivar/restaurar. El tipo no se puede cambiar al editar. Los nombres repetidos se rechazan por tipo sin distinguir mayúsculas ni espacios (también frente a archivadas); archivar pide confirmación con `window.confirm`.
  - Archivar usa `deletedAt` (borrado lógico): la categoría desaparece del registro rápido y de los filtros, pero Movimientos y su editor usan **todas** las categorías, así que los movimientos antiguos siguen mostrando el nombre y se pueden editar. Restaurar la devuelve a los selectores.
  - Verificado en Edge headless a 390×844 con el build de producción: sin desbordes horizontales en «Más» ni en Categorías, pestañas y filas con objetivos ≥44px, sheet dentro del viewport; crear, duplicado rechazado, archivar, nombre conservado en el historial, exclusión del registro rápido y restaurar.
  - `npm run test` → 98 pruebas en verde · `npm run lint` limpio · `npm run build` limpio.
  - **Siguiente paso: F3 («Me deben»), plan primero.** No programar hasta que el usuario apruebe el plan; F2 cierra el trabajo de esta sesión.
- **Cierre de Finanzas F1 completado — 2B-1 cerrado, SPEC alineado y "Transferir" desde Cuentas (14-dic)**:
  - Verificados los tres criterios de 2B-1 contra el código: día de inicio 1–31 con meses cortos y cambio de año (`src/lib/period.ts` + pruebas), presupuesto total y por categoría con barras y "Copiar mes anterior", y resumen compartido entre Inicio y la pestaña Resumen. No faltaba lógica; las casillas de 2B-1 quedaron marcadas en `TASKS.md`.
  - `SPEC.md`: "Disponible" queda documentado como saldo real de las cuentas activas (no presupuesto − gastos); también se alinearon el modelo (`transfer`, `accountId`, `transferAccountId`, `Account`) y las pestañas actuales (Resumen, Movimientos, Presupuesto, Cuentas) con el código.
  - Cuentas gana "Transferir": `App` guarda el tipo inicial del registro rápido y `QuickEntrySheet` lo aplica al abrir; el botón abre el sheet con Transferencia preseleccionada y la cuenta de origen precargada. Sin dependencias ni cambios de esquema.
  - Al probarlo se corrigió un callback: los botones "Agregar gasto" de Inicio/Resumen pasaban el evento del clic como tipo inicial y dejaban el sheet sin Gasto/Ingreso seleccionado y con etiqueta de transferencia. Ahora `openQuickEntry` valida el argumento y el botón del resumen lo llama sin argumentos.
  - A 390px los dos botones de la cabecera de Cuentas caben en una fila y se alinean a la izquierda; objetivos táctiles de 44px intactos.
  - `npm run test` → 92 pruebas en verde · `npm run lint` limpio · `npm run build` limpio (26 entradas de precache).
  - **Siguiente paso: F2** de "Cierre de Finanzas" (IDs fijos + migración de Dexie con pruebas + pantalla de Categorías desde Más).
- **Registro rápido sobre la pantalla actual sin navegar (13-dic)** — opción (a) variante mínima tras investigar el «regreso brusco» a Inicio: `src/features/finance/QuickEntrySheet.tsx` (nuevo), `src/App.tsx`, `src/features/finance/FinancePage.tsx`, `src/components/ui/Sheet.tsx`. Decisión en `docs/DECISIONS.md` (sección «Registro rápido sobre la pantalla actual»).
  - Antes: abrir desde Inicio hacía `setRoute('finance')` + abrir el sheet (vivía en `FinancePage`); al guardar se cerraba sin pasar por la animación de salida del sheet y la ruta volvía en el mismo render — corte seco, remontado de Inicio con parpadeo de datos y toast invisible desde Inicio. Ahora el sheet se monta una sola vez en `App` sobre la pantalla actual: abrir, cerrar y guardar no cambian de ruta ni remontan nada.
  - `Sheet` gana `SheetHandle.close()` (`forwardRef` + `useImperativeHandle`) para cerrar programáticamente por el mismo camino que la ×/fondo/muesca (`requestClose` con su temporizador de 250 ms y la confirmación de borrador). Al guardar («Guardar gasto»), `QuickEntrySheet.save` guarda en Dexie y llama a `sheetRef.close()`: la salida es la misma animación de cierre, sobre la pantalla actual. «Guardar y añadir otro» no cierra: conserva tipo/cuenta/fecha sobre la pantalla actual, con el monto enfocado y el scroll arriba, como antes.
  - Datos sin elevarlos: `App` carga solo cuentas/categorías/movimientos para el formulario y mantiene `refreshKey`, que sube tras guardar o deshacer; `HomePage` y `FinancePage` recargan con esa clave (su `useEffect`/`reload`) sin remontar — sin parpadeo de cifras ni salto de scroll. `FinancePage` pierde las props `quickOpen/onQuickOpenChange/onQuickSaved`, su render del sheet y la función `QuickEntrySheet`; sus dos botones «Agregar gasto» llaman a `onQuickEntry`.
  - Toast único en `App`: el de guardar (con «Deshacer») se ve también desde Inicio y la salida suave del Plan 06 aplica igual; los avisos de Movimientos (`onToast`) y Presupuesto (`onNotice`) de `FinancePage` pasan por el mismo estado en `App` vía prop `onToast`, así que nunca hay dos toasts solapados y un aviso nuevo reemplaza al anterior. Al cerrar el sheet, el formulario se restablece (tipo gasto, fecha hoy) para no heredar el uso anterior; `save` lleva además una guarda contra doble guardado mientras dura el guardado/salida.
  - `npm run test` → 92 pruebas en verde · `npm run lint` limpio · `npm run build` limpio (26 entradas de precache).
  - Queda el feel-check en iPhone (ver «Pruebas manuales pendientes», registro rápido sin navegación).
  - **Siguiente paso: ninguno obligado.** Los planes de animación 01–08 están DONE; siguen los feel-checks en iPhone anotados abajo y la hoja de ruta del producto (`docs/TASKS.md`).
- **Plan 07 de animaciones ejecutado — baseline móvil nativo + hover de «To do» gateado (13-dic)**: un solo archivo, `src/styles/index.css`. Con esto, los 8 planes de animación están DONE.
  - Tap highlight: `-webkit-tap-highlight-color: transparent` pasa a `:root` y se elimina la regla `button, input` (queda cubierta también los `<select>`; la mención redundante de `.nav-item` se dejó como estaba, según el plan).
  - `overscroll-behavior: none` en `html` y en `body`: sin pull-to-refresh ni rubber-band de página. Análisis de choques previo a aplicar (pedido en la sesión): no sustituye ni toca el `overscroll-behavior: contain` de `.sheet` (grep confirma que sigue en `index.css:73`), no bloquea el scroll propio de listas ni el scroll interno del sheet, y con el sheet abierto el fondo sigue bloqueado por JS (`Sheet.tsx`) como antes; en Safari antiguo la regla puede ser no-op, sin romper nada.
  - `button, a, [role="button"] { touch-action: manipulation; }`: permite `pan-x`/`pan-y` (el scroll que empieza sobre un botón, chip o pestaña sigue funcionando, incluidas las franjas horizontales `.tabs`/filtros) y solo quita el retardo de doble tap. La muesca del sheet **no** está incluida y conserva `touch-action: none` (`index.css:74`; además la muesca es un `<div>`, no un `<button>`, así que el arrastre del Plan 03 no se ve afectado).
  - `button, [role="button"], .sheet__handle { user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }`: solo en controles. Inputs, selects y textareas quedan fuera (no hay ningún `<textarea>` en `src`; las notas son inputs), así que seleccionar/copiar texto en campos y notas no cambia. Matiz avisado antes de aplicar: el texto **dentro** de botones-fila (movimientos, cuentas) deja de poder seleccionarse con pulsación larga — comportamiento nativo buscado por el plan; si se quiere copiar notas desde la lista, hay que revisarlo aparte.
  - Toast: `right`/`left` pasan a `max(1rem, env(safe-area-inset-*))` con el mismo formato de `.bottom-nav`/`.fab`; el `bottom` no se tocó (en ≤1023px sigue mandando su media query).
  - Hover: los tres `:hover` de «To do» (`.pomodoro-hero__task-detach`, `.task-item__action-btn` y su variante de borrar) quedan envueltos **en el mismo sitio** en `@media (hover: hover) and (pointer: fine)`, sin cambiar colores ni orden de cascada; en táctil ya no quedan pegados tras el tap y la presión `:active` sigue dando feedback. Verificado por grep: en todo `index.css` solo hay esos tres `:hover`, todos dentro del bloque gateado, y ningún `100vh` nuevo.
  - `review-animations` sobre el diff: sin hallazgos que corregir (el gateo de hover es precisamente el estándar de accesibilidad de movimiento en táctil; el resto son declaraciones de plataforma sin animación).
  - `npm run test` → 92 pruebas en verde · `npm run lint` limpio · `npm run build` limpio (26 entradas de precache).
  - Queda el feel-check en iPhone real (ver «Pruebas manuales pendientes», Plan 07): nada de esto se reproduce en emulación; en escritorio solo se puede confirmar que el hover con ratón fino sigue respondiendo.
  - **Siguiente paso: ninguno de los planes de animación queda pendiente (01–08 DONE).** Siguen los feel-checks en iPhone de los Planes 01–08 anotados abajo y la hoja de ruta del producto (`docs/TASKS.md`).
- **Plan 06 de animaciones ejecutado — salida suave del toast por el mismo borde de entrada (13-dic)**: `src/components/ui/Toast.tsx` y `src/styles/index.css`. Mismo patrón que el sheet (Plan 03): clase modificadora + temporizador para desmontar al terminar la transición.
  - Estado interno `leaving` + `leaveTimer`, con limpieza que cancela el temporizador al desmontar (un toast nuevo por `key={toast.id}` reemplaza al anterior al instante, sin salidas acumuladas). `dismiss()` (guarda contra doble llamada) lo usan el cierre automático y la `×`: funde el toast hacia abajo en 150 ms (`transition: opacity/transform 150ms var(--ease-out)` en `.toast`, `.toast--leaving { opacity: 0; transform: translateY(8px); }`, el mismo desplazamiento de la entrada `toast-in` en sentido inverso) y desmonta a los 150 ms vía el `dismissRef` existente. Detalle de implementación frente a la letra del plan: `dismiss` va envuelto en `useCallback([])` (solo usa refs y `setLeaving`, estables) y el efecto del temporizador lista `[paused, dismiss]`, para que el lint de hooks quede sin avisos sin meter la prop `onDismiss` (inestable) en las dependencias; el comportamiento es idéntico.
  - «Deshacer» no se tocó: sigue ejecutando `onAction` en el clic, sin esperar a la salida. La pausa al mantener pulsado y el cálculo de `remainingRef` al pausar/reanudar quedan igual; `TOAST_DURATION_MS` (6 s) sin cambios; la barra de progreso llega a cero en sincronía con el fundido.
  - Reduced-motion (nota del plan, paso 7): añadidas al bloque del Plan 04 solo `.toast { transition: opacity 150ms var(--ease-out); }` y `.toast--leaving { transform: none; }` — la salida es solo fundido, sin duplicar el resto del bloque (que ya anula la animación de entrada).
  - `review-animations` sobre el diff: sin hallazgos que corregir — salida por transición interrumpible (no keyframes), 150 ms con el token `--ease-out`, solo `transform`/`opacity`, camino simétrico con la entrada.
  - `npm run test` → 92 pruebas en verde · `npm run lint` limpio · `npm run build` limpio (26 entradas de precache).
  - Queda el feel-check en iPhone (ver «Pruebas manuales pendientes», Plan 06).
  - **Siguiente paso: ejecutar el Plan 07** (`docs/animations/plans/07-baseline-movil-nativo.md`): baseline móvil nativo (tap highlight, `touch-action`, overscroll, selección) y hover de «To do» gateado a ratón fino.
- **Plan 05 de animaciones ejecutado — transición de color del acento (franja), del estado de presupuesto y del acento en «To do» (13-dic)**: un solo archivo, `src/styles/index.css` (~8 reglas). Sin tocar ningún valor de color (`--accent*`, `#f2c879`, `--color-expense`), ni `tone.ts` ni `App.tsx`: el cambio de variable en `:root[data-tone=…]` dispara solo la transición en las propiedades que la consumen.
  - Fundido de 200 ms añadido a las listas `transition` existentes: `.button` (`background-color` + `color`), `.fab` (`background-color`), `.budget-progress__fill` (`background-color`; las clases `--warning`/`--exceeded` no se tocaron) y, en «To do», `.task-item__badge--pomodoro` (`color`), `.task-item__current-badge` (`background-color`) y `.current-task-card__icon` (`color`). El punto de estado del Pomodoro usa 150 ms, como los puntos de ciclo ya existentes; sus clases `--running`/`--paused`/`--completed` no se tocaron (fundido de color, sin pulso).
  - No se tocó el `.chip` general: el color seleccionado en el registro rápido sigue cambiando al instante. Tampoco el octágono de Inicio, los puntos de ciclo, el checkbox ni la fila actual (ya transicionaban), ni las prioridades ni `accent-color`.
  - `review-animations` sobre el diff: un hallazgo corregido — la declaración literal en `.tone-options .chip`, por especificidad (0,2,0) sobre `.chip` (0,1,0), sustituía por completo la transición de presión heredada del Plan 01 y escapaba del bloque reducido del Plan 04. Corrección: la lista de `.tone-options .chip` conserva `transform`/`opacity` de 150 ms junto a los tres colores de 200 ms, y se añadió `.tone-options .chip { transition: opacity 150ms var(--ease-out); }` dentro del bloque `prefers-reduced-motion` del Plan 04 (misma especificidad, más abajo en el archivo), para que con movimiento reducido esos chips también queden solo en opacidad. El resto de fundidos nuevos son de solo color (sin movimiento), con el token `--ease-out` existente y ≤200 ms; el cambio de franja es raro y el de presupuesto ocasional, así que el gate de frecuencia pasa.
  - `npm run test` → 92 pruebas en verde · `npm run lint` limpio · `npm run build` limpio (26 entradas de precache).
  - Queda el feel-check en iPhone (ver «Pruebas manuales pendientes», Plan 05).
  - **Siguiente paso: ejecutar el Plan 06** (`docs/animations/plans/06-toast-salida.md`): dar salida al toast; ver su nota de reduced-motion (el bloque del Plan 04 ya existe en su forma final).
- **Plan 04 de animaciones ejecutado — reduced-motion por superficie y limpieza de la splash (13-dic)**: `src/styles/index.css`, `index.html` y `src/features/tasks/PomodoroTimer.tsx`.
  - CSS: el martillo global (`*` a 1 ms) se sustituye por reglas por superficie bajo `prefers-reduced-motion: reduce` — solo queda el `*` de `scroll-behavior`. Se anulan las animaciones de `.page`, `.fab`, `.sheet`, `.sheet-backdrop` y `.toast` (y la barra `.toast__progress`, que sigue cerrándose sola a los 6 s sin anunciar el tiempo); `.sheet` pasa a fundido de opacidad de 150 ms con `.sheet--closing { transform: none; }` (absorbidas aquí las guardas de los Planes 01/03/08, sin duplicarlas fuera del bloque); botones, chips, navegación y controles de tareas conservan solo la transición de opacidad de 150 ms y al pulsar bajan a `opacity: .75` sin encogerse (`transform: none`); la píldora de navegación se funde en opacidad sin escalar; la barra de presupuesto pierde su `transition` (salta al valor final). Sin movimiento normal cambiado y sin tocar las transiciones de solo color de «To do» que no se listan (puntos de ciclo, fondo de la fila actual).
  - Splash (`index.html`): fuera el `will-change` permanente de `.splash-logo` y la transición duplicada de `#splash` dentro del media query reducido (la base ya la declara); comentario sobre `#splash` indicando que su `cubic-bezier(0.16, 1, 0.3, 1)` replica `--ease-out` (`src/styles/index.css:15`) y debe mantenerse sincronizado. No se tocaron las constantes de `src/lib/splash.ts` ni el pulso con movimiento normal.
  - `aria-live`: fuera el `aria-live="polite"` de los dígitos del reloj (cambiaban cada segundo) y dentro el de la etiqueta de estado (`<span aria-live="polite">{statusLabel}</span>`), que solo cambia al actuar o al completar. Comprobado por grep: en `src` queda un único `aria-live` (el de la etiqueta de estado); el intervalo de 1 s, el formato y `tabular-nums` no se tocaron.
  - `review-animations` sobre el diff: sin hallazgos — todas las animaciones del CSS quedan cubiertas por selector bajo movimiento reducido (`.page`, `.fab`, `.toast`, `.toast__progress` y la splash en `index.html`) y las transiciones restantes son de solo color u opacidad; el feedback de opacidad al pulsar se conserva en cada superficie listada.
  - `npm run test` → 92 pruebas en verde · `npm run lint` limpio · `npm run build` limpio (26 entradas de precache).
  - Queda el feel-check en iPhone (ver «Pruebas manuales pendientes», Plan 04).
  - **Siguiente paso: ejecutar el Plan 05** (`docs/animations/plans/05-color-acento-y-presupuesto.md`): fundido de color del acento por franja, del estado de presupuesto y de los acentos de «To do» (~200 ms; los chips del registro rápido siguen instantáneos).
- **Plan 03 de animaciones ejecutado — sheet simétrico e interrumpible, cierre por velocidad (11-dic)**: `src/lib/sheet.ts` (+ pruebas), `src/components/ui/Sheet.tsx` y `src/styles/index.css`. Sin tocar ningún sheet consumidor (registro rápido, cuenta, presupuesto, movimiento, `TaskSheet`, `PomodoroSettingsSheet` se benefician por el `Sheet` compartido) ni los valores de presión de los Planes 01/08.
  - CSS: fuera `sheet-up`/`fade-in` (grep en `src` e `index.html` sin referencias); entrada por `@starting-style` (`translateY(100%)` + opacidad 0) y salida por `.sheet--closing`, mismo camino desde el borde inferior; `.sheet` y `.sheet-backdrop` a 250 ms con `--ease-out` (backdrop hereda la transición; `--closing` ya no la redefine). Bajo `prefers-reduced-motion`: `.sheet { transition: opacity 150ms … }` y `.sheet--closing { transform: none; }` (el martillo global de 1 ms sigue hasta el Plan 04, que absorbe estas reglas sin duplicarlas).
  - Lógica: `SHEET_FLICK_VELOCITY_PX_PER_MS = 0.11` y cuarto parámetro `velocityPxPerMs = 0` en `resolveSheetDrag` (las llamadas de 3 argumentos no cambian); 3 casos nuevos en `sheet.test.ts` (flick rápido de 40 px cierra, arrastre lento de 40 px revierte, flick hacia arriba nunca cierra). En `Sheet.tsx` la velocidad se suaviza por evento de puntero (`0.7` anterior + `0.3` instantánea) y los temporizadores pasan a 250/250.
  - Interrumpibilidad (más allá de los pasos literales, necesario para agarrar sin saltos): al apoyar el dedo se captura la posición visual actual (`getComputedStyle`) como base del arrastre — la entrada a mitad, una vuelta atrás y un cierre en curso se agarran desde donde están; agarrar durante el cierre cancela su temporizador; soltar quieto un sheet en vuelo no cuenta como toque en la muesca; si el dedo lleva >100 ms quieto antes de soltar, la velocidad guardada se descarta. La decisión de cierre usa el desplazamiento y la velocidad del dedo; lo visual suma la base capturada.
  - `review-animations` sobre el diff: un hallazgo corregido — la vuelta atrás esperaba 250 ms quieta y luego transicionaba otros 250 ms; ahora libera con `transform: 0` y transiciona al momento desde la posición del dedo. Sin springs ni `requestAnimationFrame` (DESIGN §7 manda CSS puro; la salida conserva 250 ms fijos aunque el flick decida el cierre).
  - Verificación en navegador (Edge headless por CDP, preview a 390×844, CSS ralentizado a 2500 ms donde se indica): duraciones computadas sheet/backdrop `0.25s`; agarre a mitad de entrada con salto de 0 px en registro rápido y `PomodoroSettingsSheet` (≈3 px en `TaskSheet`, latencia de despacho); cerrar con `×` a mitad de entrada reorienta desde la posición actual (ty 87→240 en ralentizado) con el fondo fundiéndose a la par (0,86→0,61); agarrar a mitad de cierre: salto 0 px, temporizador cancelado (sigue montado a los 500 ms) y arrastrar arriba revierte; flick de 40 px rápido cierra; arrastre lento de 40 px vuelve al instante (ty 40→4 en ~60 ms tras soltar).
  - `npm run test` → 92 pruebas en verde (14 archivos; `sheet.test.ts` 9, con los 3 casos nuevos) · `npm run lint` limpio · `npm run build` limpio (26 entradas de precache).
  - Queda el feel-check en iPhone (ver «Pruebas manuales pendientes», Plan 03). Ojo: `@starting-style` requiere Safari ≥ 17.4; si el iPhone de prueba es anterior, parar y reportar (sin fallback con keyframes).
  - **Siguiente paso: ejecutar el Plan 04** (`docs/animations/plans/04-reduced-motion-y-splash.md`): reduced-motion por superficie y limpieza de la splash; su bloque absorbe las guardas `.sheet`/`.sheet--closing` de este plan (paso 1 del Plan 04).
- **Plan 02 de animaciones ejecutado — entrada de página solo opacidad (11-dic)**: un solo archivo, `src/styles/index.css`.
  - `.page` pasa a `animation: page-fade 150ms var(--ease-out)`; el keyframe sustituye a `page-enter` en el mismo grupo y solo declara `from { opacity: 0; }`, sin `translateY`.
  - `page-enter` ya no existe en `src` ni en `index.html` (solo quedan menciones históricas en `docs/`). No se tocaron pestañas internas de Finanzas, Pomodoro, «To do», splash ni se añadieron entradas secundarias.
  - Con `prefers-reduced-motion` el fundido sigue siendo imperceptible por el martillo global de 1 ms; el Plan 04 reemplaza ese bloque.
  - `npm run test` → 89 pruebas en verde · `npm run lint` limpio · `npm run build` limpio (26 entradas de precache). `review-animations` sobre el diff: sin hallazgos.
  - Queda el feel-check en iPhone (navegar Inicio ↔ Finanzas ↔ To do ↔ Más repetidamente: sin desplazamiento, sin rebotes).
  - **Siguiente paso: ejecutar el Plan 03** (`docs/animations/plans/03-sheet-simetrico-y-velocity.md`): entrada y salida simétricas del sheet, interrumpibles y con cierre por velocidad.
- **Plan 08 de animaciones ejecutado — presión en filas de tareas y «Desvincular» (11-dic)**: un solo archivo, `src/styles/index.css`.
  - `.task-item__checkbox`, `.task-item__action-btn` y `.pomodoro-hero__task-detach` se suman al grupo `:active` con el mismo `transform: translateY(1px) scale(.98)` del Plan 01.
  - Se añadió `transform 150ms var(--ease-out), opacity 150ms var(--ease-out)` a las transiciones ya existentes de checkbox y botones de fila; en «Desvincular» se añadió la lista completa con su `color` (antes no tenía transición). No hay segundas declaraciones `transition`.
  - Marcar tareas sigue siendo instantáneo: solo se anima el hundimiento bajo el dedo; check, tachado, fondo de fila y distintivo «Actual» no se tocaron (el color del checkbox conserva su transición previa de 150 ms, ya existente).
  - En `prefers-reduced-motion: reduce` los tres controles conservan solo opacidad al pulsar (`transform: none; opacity: .75`). El martillo global de 1 ms sigue hasta que se ejecute el Plan 04, que reemplaza el bloque.
  - `npm run test` → 89 pruebas en verde · `npm run lint` limpio · `npm run build` limpio (26 entradas de precache). `review-animations` sobre el diff: sin hallazgos.
  - Queda el feel-check en iPhone (checkbox marcando/desmarcando rápido, llama/lápiz/borrar y «Desvincular» con un foco corriendo).
  - **El Plan 02 ya se ejecutó** (ver el bloque más reciente).
- **Plan 01 de animaciones ejecutado — presión consistente y entrada del FAB (11-dic)**: un solo archivo, `src/styles/index.css`.
  - `.icon-button` y `.chip` ahora usan la misma transición que `.button`: `transform 150ms var(--ease-out), opacity 150ms var(--ease-out)`. No se añadió transición de color/fondo: el chip seleccionado sigue cambiando al instante.
  - `.fab` entra con `animation: fab-in 150ms var(--ease-out)` (`opacity` 0→1 y `scale(.92)`→1, keyframes junto a los demás). Corre solo al montar: al volver desde «Más» entra una vez; entre Inicio y Finanzas no se repite porque el botón permanece montado en la misma posición del árbol de React.
  - Dentro del bloque `prefers-reduced-motion: reduce` existente se añadió `.fab { animation: none; }` (el Plan 04 sigue TODO: al ejecutarlo, reemplaza el bloque y ya incluye `.fab`).
  - `npm run test` → 89 pruebas en verde · `npm run lint` limpio · `npm run build` limpio (26 entradas de precache). `review-animations` sobre el diff: sin hallazgos.
  - Queda el feel-check en iPhone (chips del sheet, `×` de cerrar, FAB al volver de «Más» y con «Reducir movimiento»).
  - **El Plan 08 ya se ejecutó** (ver el bloque más reciente).
- **Auditoría de animaciones completada — solo lectura (main @ `4a94681`, con el merge de Pomodoro `982dae5` incluido)**: `docs/animations/AUDIT.md` + 8 planes en `docs/animations/plans/` (01 presión/FAB → 08 presión en filas de tareas → 02 página → 03 sheet → 04 reduced-motion/splash → 05 color de franja → 06 toast → 07 baseline móvil), cada uno autocontenido para una sesión con un commit. La extensión añadió los hallazgos F9–F13 de To do (presión en checkbox/filas, hover sin gatear, color del punto de estado y del acento en To do, `aria-live` del reloj) y revisó los planes 01–07 contra el CSS ya mergeado. No se tocó código. Confirmado con `git status` al empezar la extensión: `main` sincronizado con `origin/main` y el merge de Tareas + Pomodoro ya dentro; esta extensión sí auditó To do (timer: nada se mueve mientras corre — sin progreso, pulso ni flip de dígitos; marcar tareas: instantáneo, solo presión bajo el dedo). **Los Planes 01, 08 y 02 ya se ejecutaron** (ver el bloque más reciente); sigue el Plan 03 (`docs/animations/plans/03-sheet-simetrico-y-velocity.md`). Recordatorio que ya traían esos planes: los Planes 01/03/08 mencionan guardas de `prefers-reduced-motion`; si se ejecutan antes que el 04, no duplicarlas al llegar al 04 (el 06 solo añade dos reglas concretas, ver su paso 7).
- **Fase 4D completada — Integración de pantalla combinada, navegación e Inicio (30-nov)**:
  - Vista combinada `TasksPage`: PomodoroTimer en bloque superior + TaskList en bloque inferior en móvil (scroll fluido vertical); vista en 2 columnas en PC (≥1024px) con CSS responsive `grid-template-columns: minmax(340px, 400px) minmax(0, 1fr)`.
  - Navegación actualizada (`src/components/ui/Navigation.tsx`): 4.ª pestaña nombrada literalmente **"To do"** (`AppRoute: 'home' | 'finance' | 'todo' | 'more'`) con icono offline `ListTodo` de lucide-react, hit target accesible de 44 px, `repeat(4, 1fr)` en `BottomNav` y cuarto ítem correspondiente en `SideNav`. Pruebas en `Navigation.test.ts` actualizadas y pasando (4/4).
  - Tarjeta de tarea actual en Inicio (`CurrentTaskCard`): muestra el título de la tarea activa, pomodoros completados en el día de hoy con `countCompletedPomodorosToday(sessions, today)` y botón directo "Iniciar foco" que navega a To do; o estado vacío accesible con "Elegir tarea".
  - Integración en `src/App.tsx`: enrutamiento completo a `'todo'`, carga de tareas y sesiones en `HomePage` para alimentar `CurrentTaskCard`, y sin interferencias con el FAB ni con el flujo de Finanzas.
  - Estilos integrados en `src/styles/index.css`: `.current-task-card*`, `.tasks-page__columns`, layout responsive para escritorio y móvil respetando safe areas y tokens de `DESIGN.md`.
  - 89 pruebas unitarias pasando, ESLint limpio sin errores/warnings y `npm run build` exitoso con service worker PWA actualizado (26 assets precacheados).
- **Fase 4C completada — Tareas: Lista, alta rápida y asignación de tarea actual (23-nov)**:
  - Componente `TaskItem`: fila de tarea con checkbox táctil accesible (≥44×44 px), título legible (tachado en completada), badges de prioridad de 3 niveles con símbolos y texto explícito (`▲ Alta`, `▬ Media`, `▼ Baja`) aptos para daltónicos, fecha relativa (`formatTaskDueDate`: Hoy, Mañana, D/M) y contador de pomodoros vinculados.
  - Acción de 1 toque para fijar tarea actual (`isCurrent: true`) con icono de llama (`Flame`) y badge "Actual".
  - Edición y borrado lógico (`deletedAt`) con confirmación segura.
  - Componente `TaskSheet`: bottom sheet para alta y edición rápida con autofocus en el título, selector de 3 prioridades, chips de fecha rápida (Hoy/Mañana/Sin fecha/Otra con date input) y toggle para fijar como tarea actual.
  - Componente `TaskList`: filtros por chip para "Pendientes" y "Completadas" con contadores, botón destacado de "Nueva tarea" y estados vacíos claros.
  - Helper puro `formatTaskDueDate` añadido en `src/lib/tasks.ts` con prueba unitaria (89 pruebas pasando en total).
- **Fase 4B completada — Pomodoro: Temporizador resiliente y control de sesión (23-nov)**:
  - Componente `PomodoroTimer` con selector de modalidad (Foco, Descanso corto, Descanso largo), dígitos tabulares (`font-variant-numeric: tabular-nums`) grandes, controles táctiles (≥44×44 px) de inicio/pausa/reanudación/reinicio/salto, e indicador de 4 pomodoros hacia el descanso largo (`● ● ○ ○` con texto accesible).
  - Configuración mediante engranaje (⚙) en cabecera con sheet inferior `PomodoroSettingsSheet`: duraciones ajustables y auto-start de descansos, persistidos en `localStorage` con fallback seguro a defaults.
  - Resiliencia ante suspensión en iOS mediante listeners de `visibilitychange` y `focus` que recalculan de inmediato por marcas de tiempo (`targetEndAt`).
  - Helper defensivo de Screen Wake Lock (`src/lib/wakeLock.ts`) con solicitud en foco y liberación al pausar/completar o en entornos sin soporte.
  - Helper defensivo de Web Audio API (`src/lib/sound.ts`) con oscilador sintético de doble tono (~587Hz -> ~880Hz) sin archivos de audio externos.
  - Registro automático en Dexie de sesiones completadas (`db.pomodoroSessions`) con vínculo a la tarea actual si está activa.
  - 6 nuevas pruebas unitarias añadidas (88 pruebas pasando en total).
- **Fase 4A completada — Datos, tipos y lógica pura (23-nov)**: Esquema Dexie v3 implementado con migración declarativa sin pérdida de datos v1 ni v2 (`tasks` y `pomodoroSessions`). Tipos `Task`, `PomodoroSession`, `PomodoroSettings`, `TaskPriority` ('low' | 'medium' | 'high'), `TaskStatus`, `PomodoroSessionType`. Lógica pura de tareas en `src/lib/tasks.ts` y lógica pura de Pomodoro en `src/lib/pomodoro.ts` (cálculo inmune a suspensión de iOS con marcas de tiempo `targetEndAt`, pausas acumuladas sin desfase, salto temporal simulado de 25 min, ciclos de 4 pomodoros y `autoStartBreaks`). 21 nuevas pruebas unitarias añadidas (82 pruebas en total pasando).
- **Iconos en la barra de navegación integrados con Lucide (23-nov)**: Reemplazo de los puntos huecos en `BottomNav` y `SideNav` por iconos semánticos offline (`LayoutDashboard` para Inicio, `Wallet` para Finanzas, `Ellipsis` para Más) desde `lucide-react`. Tamaño 24px, strokeWidth uniforme de 2 y color con `currentColor`. Estado activo diferenciado de forma accesible sin depender solo del color (peso tipográfico 750 vs 500, opacidad y píldora indicadora `.nav-item__indicator` animada únicamente con `transform`/`opacity`). Accesibilidad garantizada con `aria-label`, `aria-current="page"`, `aria-hidden="true"` en iconos, hit area mínima de 44×44 px y safe areas de iOS respetadas. 4 pruebas unitarias añadidas (61 pruebas en total).
- **Planificación de la Fase 4 — Tareas + Pomodoro ("To do") completada y ajustada con decisiones de usuario (23-nov)**: Especificación funcional, técnica y modelo de datos documentados en `docs/SPEC.md`; decisiones registradas en `docs/DECISIONS.md` (pestaña "To do", engranaje de configuración en pantalla, 3 niveles de prioridad Baja/Media/Alta, Web Audio API sintético, autoStartBreaks configurable y aceptación de suspensión en iOS); desglose en 4 subfases modulares y committeables (4A a 4D) con criterios de aceptación en `docs/TASKS.md`. Listo para arrancar la implementación en 4A sin tocar código en esta sesión.
- Pantalla de carga (splash) implementada (23-nov): HTML y CSS inline en `index.html` con fondo `#050505`, logo SVG blanco centrado inline, animación de pulso suave (solo transform/opacity), respeto a `prefers-reduced-motion`, ocultamiento con fade de 250 ms y mínimo visible de 350 ms activado desde `src/main.tsx` mediante `dismissSplash()`, y eliminación limpia del DOM. 9 pruebas unitarias añadidas (57 pruebas en total).
- Logo de marca actualizado (17-nov): `public/nuevos-logos/` es la fuente; los iconos PWA, favicon y apple-touch se regeneran con `npm run generate-pwa-assets`. El detalle hexagonal pasó a octágono. Ver `docs/DECISIONS.md`.
- Fase en curso: Cierre de Finanzas — F1 y F2 cerrados; sigue F3 («Me deben», plan primero, sin programar hasta aprobación).
- Bloques 2A-1 a 2A-3 cerrados (ver commits `75df3ef`, 2A-2, `3ca3aba`).
- Pulido de Finanzas cerrado (`fix(finance)`): 
  - Los chips y demás botones no envían el formulario por accidente: `Chip`, `IconButton`, `Tabs` y `Button` usan `type="button"` por defecto; solo "Guardar…" y "Guardar y añadir otro" envían.
  - Herencia de fuente consolidada en la base de estilos: `button, input, select, textarea { font: inherit }`.
  - El sheet congela el scroll del fondo (truco `position: fixed` en `body` para Safari iOS, restaurado al cerrar, incluso por error) y usa `overscroll-behavior: contain` en su contenido.
  - El sheet se cierra arrastrando la muesca hacia abajo (umbral en `src/lib/sheet.ts`, animación con `transform`), tocando la muesca o el fondo; con borrador sin guardar pide confirmación y al descartar limpia el formulario. Los cierres tienen animación de salida (200 ms, solo `transform`/`opacity`).
  - El toast con Deshacer se cierra solo a los ~6 s con barra de progreso (`transform: scaleX`), se pausa mientras se mantiene presionado y un aviso nuevo reemplaza al anterior (componente `src/components/ui/Toast.tsx`, timing en `src/lib/toast.ts`).
  - "Guardar y añadir otro" limpia monto y nota, sube el scroll del sheet y vuelve a enfocar el monto (teclado numérico), conservando tipo, cuenta y fecha.
  - En Inicio, "Agregar gasto" abre el sheet de registro (estado del sheet elevado a `App`); ya no está deshabilitado.
- **Bloque 1 completado**: Header duplicado en móvil arreglado (ocultar `.side-rail` en móvil), logo hexágono reemplazado por SVG blanco (`/logo-white.svg`). Commit `518b20b`.
- **Bloque 2 completado**: "Disponible" en Resumen ahora usa saldo real de cuentas (`totalActiveAccountBalanceCents`: saldo inicial + ingresos − gastos ± transferencias) en lugar del cálculo basado en presupuesto. El texto "por día" muestra "Sin margen para este período" cuando disponible ≤ 0. Agregadas 6 pruebas Vitest (solo ingresos, ingresos y gastos, saldo negativo, último día del período, días restantes = 0). Commit `6a0aa1d`.
- **Bloque 3 completado**: Revisión visual a 390px con Impeccable/Taste. Cambios:
  - `.chip` `min-height: 36px → 44px` (touch target AA).
  - `.budget-total` y `.budget-row__header` agregan `flex-wrap: wrap` para no desbordar en 390px.
  - Padding de chip ajustado a `.5rem .875rem` para mejor hit area.
  - Contraste verificado: todos los tokens cumplen AA (muted/soft/line, income/expense, accent por tono).
  - Jerarquía tipográfica `clamp()` y `tabular-nums` intacta. Espaciado coherente.
  - Commit `f7773ad`.
- **Regresiones post-Bloque 1/3 corregidas** (sesión 13-nov):
  - **A. Barra lateral desaparecida en escritorio** — causa: `.side-rail { display: none }` quedó en la base CSS (se aplicaba a todas las anchuras) y el media query `≥1024px` no restauraba `display`. Corrección: `display: block` dentro de `@media (min-width: 1024px)`. Commit `36b539b`. Este commit también arrastró una actualización pendiente de HANDOFF de la sesión anterior (documental).
  - **B. Logo no cargaba** — causa: `<img src="/logo-white.svg">` era ruta absoluta; con base `/DashBoardPersonal/` (GitHub Pages) resolvía fuera de la subruta (404). Corrección: `${import.meta.env.BASE_URL}logo-white.svg` en ambos headers + `width/height={30}` fijos + `alt=""`/`aria-hidden` (el texto "Ángel" es el nombre accesible). Se creó `src/vite-env.d.ts` (`/// <reference types="vite/client" />`) para tipar `import.meta.env`. Commit `48d0c45`.
  - Selectores muertos `.brand__hex` eliminados (el hexágono decorativo sigue vivo en `empty-state__hex`; el de Inicio pasó al bloque "Disponible.", ver abajo).
- No hay trabajo pendiente sin confirmar en este punto.

## Pulido visual móvil (13-nov, segunda sesión)

Revisión con Impeccable/Taste (dial de movimiento bajo) y aplicación solo de arreglos claros; un commit por pantalla, cada uno con lint + build + test en verde:

- `b8250dc` polish(nav): FAB de 56px abajo a la derecha (acento, sin sombra) para abrir el sheet en Inicio y Finanzas ≤1023px; los botones "Agregar gasto" del header y de summary-actions quedan ocultos en móvil vía CSS; ≥1024px sin FAB (botón del header + side nav). Toast con objetivos táctiles de 44px ("Deshacer" 78×44, cierre 25×44) y colocado sobre el FAB; `.main` con padding inferior en móvil para que el FAB no tape contenido.
- `5c5b09a` polish(home): hexágono de marca detrás del bloque "Disponible." solo en Inicio (`.page--home .summary-available::before`, estático, opacidad .14); aire superior en ≤420px (`.page__title` 2.8rem → 1.9rem); CSS muerto eliminado (`.home-hero`, `.eyeless-label`).
- `be67b2b` polish(summary): disponible negativo se tiñe con `--color-expense` (`.summary-value--negative`); `tabular-nums` en `.summary-alert`; flex-wrap en `.finance-section-header`.
- `11adfbc` polish(movements): las 4 pestañas de Finanzas caben a 390px (gap 0 y padding reducido ≤420px).
- `eac0439` polish(budget): warning legible sin depender solo del color ("Quedan $X. Cerca del límite."); tabular en `.budget-row small`.
- `ff1d460` polish(accounts): EmptyState consistente en Cuentas y confirmación al archivar (`window.confirm`).
- `f33752e` polish(finance): botones de encabezado a la derecha (`.finance-section-header .button { margin-left: auto }`); `.finance-month` 11rem → 13rem para no truncar "noviembre de 2026".
- `e194557` polish(home): hexágono contenido tras la cifra (top -58, right -44, no cruza el copy) y copy ámbar en SummarySection con palabras ("Quedan $X. Cerca del límite.").
- `88f0102` polish(movements): mayúscula solo en la inicial de la fecha del día ("Viernes, 13 de noviembre", ya no "De Noviembre").

**Tradeoff documentado**: al guardar un gasto desde Inicio la app vuelve a Inicio y el toast con Deshacer (lo dibuja FinancePage) no se ve allí; la confirmación queda en "Últimos movimientos" de Inicio. Guardando desde Finanzas sí se ve el toast (verificado en vivo: aparece sobre el sheet incluso con "Guardar y añadir otro", z-index 30 sobre el backdrop 20, botones de 44px medidos).

### Verificación con capturas (arnés de iframes + browser real, 13-nov)

| Ancho | Vistas verificadas | overflowX |
|---|---|---|
| 390 | Inicio (hexágono, ámbar, FAB), Finanzas Resumen/Movimientos/Presupuesto/Cuentas, sheet con scroll hasta acciones, disponible negativo en rojo (−$110.50 con "Sin margen para este periodo."), toast sobre el sheet con botones de 44px | 0 |
| 768 | Inicio, Resumen, Presupuesto | 0 |
| 1280 | Inicio, Resumen, Movimientos, Presupuesto, Cuentas (zoom 0.71 en el arnés), FAB oculto (`display: none`) y side rail visibles | 0 |

- Consola sin errores en todas las pasadas; sin desbordes ni elementos duplicados.
- Comportamiento tras guardar verificado en vivo: desde Inicio vuelve a Inicio; con "Guardar y añadir otro" se queda en Finanzas, sheet abierto, monto limpio y toast visible.
- Limpieza al cerrar: los movimientos de prueba ($1,200 + cuatro de $1 en Ahorro) se borraron de la DB dev vía Dexie y el arnés temporal (`public/arnes.html`) se eliminó sin haber entrado jamás en un commit; `npm run build` vuelve a 24 entradas de precache.

## Avance de 2B-1

- Paso 1 cerrado: la lógica pura de período financiero, presupuestos y resumen está en `src/lib/period.ts` y `src/lib/budget.ts`, con pruebas para días 29/30/31, cambio de año, límites y transferencias.
- Movimientos y Presupuesto ya resuelven el mismo período mediante una única función compartida.
- Último commit estable de implementación: `e4358e1` (`feat(finance): add configurable budget period logic`).

- Paso 2 cerrado: Finanzas tiene pestañas para Movimientos, Presupuesto y Cuentas. Presupuesto permite cambiar el día de inicio, editar total y límites por categoría, ver el estado de cada límite y copiar los valores activos del período anterior.
- Último commit estable de implementación: `af74f6a` (`feat(finance): add budget controls and period setting`).

## Plan de Implementación Fase 4 (Tareas + Pomodoro) — Paso 1: PLANEAR

### Subfases pendientes identificadas
- **Fase 4A**: Completada y verificada en sesión previa (esquema Dexie v3 con pruebas de migración v1/v2 intactos, tipos en `src/db/types.ts`, lógica pura en `src/lib/tasks.ts` y `src/lib/pomodoro.ts` con 21 pruebas unitarias pasando, total 82 pruebas).
- **Fase 4B (Pendiente)**: Pomodoro: Temporizador resiliente y control de sesión.
- **Fase 4C (Pendiente)**: Tareas: Lista, alta rápida y asignación de tarea actual.
- **Fase 4D (Pendiente)**: Integración de pantalla combinada, navegación e Inicio.

### Orden de ejecución
1. **Fase 4B**: Pomodoro Timer + Wake Lock + Sonido sintético Web Audio API + Sheet de configuración.
2. **Fase 4C**: Componentes de Tareas (`TaskItem`, `TaskList`, `TaskSheet`) con checkbox táctil, prioridades accesibles y tarea actual.
3. **Fase 4D**: Integración completa en `TasksPage`, 4.ª pestaña "To do" en `Navigation`, tarjeta en `HomePage` y ajustes responsive.

### Archivos por subfase
- **4B**:
  - `src/lib/wakeLock.ts` y `src/lib/wakeLock.test.ts`
  - `src/lib/sound.ts` y `src/lib/sound.test.ts`
  - `src/features/tasks/PomodoroTimer.tsx`
  - `src/features/tasks/PomodoroSettingsSheet.tsx`
  - `src/styles/index.css`
- **4C**:
  - `src/features/tasks/TaskItem.tsx`
  - `src/features/tasks/TaskList.tsx`
  - `src/features/tasks/TaskSheet.tsx`
  - `src/styles/index.css`
- **4D**:
  - `src/features/tasks/TasksPage.tsx`
  - `src/components/ui/Navigation.tsx` y `src/components/ui/Navigation.test.ts`
  - `src/features/tasks/CurrentTaskCard.tsx`
  - `src/App.tsx`
  - `src/styles/index.css`

### Riesgos identificados y mitigación
1. **Migración de Dexie preservando Finanzas**:
   - *Riesgo*: Corrupción o pérdida de tablas `accounts`, `transactions`, `categories`, `budgets`.
   - *Mitigación*: El esquema v3 ya está definido declarativamente y verificado con prueba unitaria en `src/db/database.test.ts` que simula una base de datos v2 con cuentas y transacciones y valida su permanencia intacta tras migrar a v3.
2. **Suspensión del temporizador en iOS**:
   - *Riesgo*: `setInterval` se congela cuando Safari pasa a segundo plano o se apaga la pantalla, provocando desvíos en el tiempo restante.
   - *Mitigación*: El tiempo se basa exclusivamente en marcas de tiempo (`targetEndAt = now + remainingMs`). Los listeners de `visibilitychange` y `focus` llaman de inmediato a `evaluateTimer(state, settings, Date.now())` al volver a primer plano para recalcular o completar la sesión sin desfase.
3. **Bloqueo de Web Audio API en Safari iOS**:
   - *Riesgo*: AudioContext bloqueado si no hay interacción previa del usuario.
   - *Mitigación*: Desbloqueo silencioso o reanudación del AudioContext en el evento click/touch de inicio del temporizador.
4. **Soporte dispar de Screen Wake Lock**:
   - *Riesgo*: Falla en navegadores que no lo soportan o rechazo de permisos.
   - *Mitigación*: Verificación `'wakeLock' in navigator` y captura defensiva con `try/catch`.
5. **Accesibilidad para daltonismo**:
   - *Riesgo*: Dependencia exclusiva de color para estados y prioridades.
   - *Mitigación*: Prioridades etiquetadas con texto ("Baja", "Media", "Alta") y distintivos de forma; números tabulares; estados del temporizador con etiquetas explícitas.

### Decisiones tomadas por el agente para preguntas abiertas
1. **Icono de navegación para "To do"**: Usar `ListTodo` de `lucide-react` para la 4.ª pestaña en `BottomNav` y `SideNav`.
2. **Sonido de finalización de Pomodoro**: Generador de tono sintético mediante Web Audio API en `src/lib/sound.ts` (tono de dos notas limpias ~587Hz y ~880Hz con envolvente suave en 300 ms, 0 dependencias externas).
3. **Screen Wake Lock**: Solicitud automática solo mientras el temporizador está en estado `'running'` y fase `'focus'`. Liberación automática al pausar, terminar, saltar fase o desmontar el componente.
4. **Almacenamiento de configuración de Pomodoro**: `localStorage` bajo la clave `'dashboard-pomodoro-settings'` usando `PomodoroSettings`, con fallback seguro a `DEFAULT_POMODORO_SETTINGS`.
5. **Borrado de tareas**: Borrado lógico (`deletedAt`) con diálogo nativo `window.confirm` para confirmación inmediata sin dependencias adicionales.

### Verificación de criterios de aceptación
- `npm run test` (pruebas de wakeLock, sound, timer, tareas, navegación y migración).
- `npm run lint` (ESLint estricto sin errores ni warnings).
- `npm run build` (TypeScript estricto y Vite build limpio con assets de PWA intactos).
- Verificación manual conceptual de responsive (390px vs 1024px), safe areas y controles >= 44x44 px.

## Siguiente fase

- **Fase 4 (Tareas + Pomodoro) 100% completada (4A, 4B, 4C y 4D)**.
- **Siguientes pasos según hoja de ruta**:
  - Retomar **Fase 2B-1** (Finanzas: Período, presupuesto y resumen) o avanzar a **Fase 5** (Pulido, hábitos, notas, exportar/importar JSON).

## Verificación

```text
npm run test    # 89 pruebas pasando
npm run lint    # limpio sin errores
npm run build   # TypeScript y Vite build limpio
```

### Verificación de las regresiones (13-nov, con `npm run preview` y browser real)

Base de preview: `/DashBoardPersonal/`. Arnés de iframes a 390/768/1280 px (media queries evaluadas dentro de cada frame). Resultados con `getComputedStyle`:

| Ancho | `.side-rail` | `.mobile-brand` | `.bottom-nav` | `.side-nav` | Logo |
|---|---|---|---|---|---|
| 390 | `none` | `flex` | `grid` | `none` | 200 ✓ |
| 768 | `none` | `flex` | `grid` | `none` | 200 ✓ |
| 1280 | `block` | `none` | `none` | `grid` | 200 ✓ |

- Logo: `naturalWidth > 0`, `currentSrc = /DashBoardPersonal/logo-white.svg`, HTTP 200, consola sin errores.
- Service worker: `dist/sw.js` incluye `logo-white.svg` en `precacheAndRoute` (carga sin conexión).
- Capturas de pantalla revisadas a los tres anchos (una sola barra de marca visible en cada uno).

## Pruebas manuales pendientes

- **Categorías (F2)**: en iPhone, abrir «Más» → «Abrir categorías»; comprobar que la navegación sigue marcando «Más» y que «Volver a Más» regresa. Crear una categoría de gasto y otra de ingreso; intentar crear una repetida cambiando mayúsculas y espacios (debe rechazarse con el aviso). Editar un nombre y verlo ya actualizado en los chips del registro rápido y en el historial. Archivar una categoría usada por un movimiento: deja de aparecer en el registro rápido y filtros, pero el movimiento antiguo conserva el nombre y se puede abrir; restaurarla desde «Archivadas» la devuelve a los chips. Verificar que no hay desbordes a 390px y que las filas, pestañas y botones se tocan cómodamente.
- **Registro rápido sin navegación (sheet sobre la pantalla actual)**: en iPhone, desde Inicio, tocar el FAB «+» (y en escritorio, «Agregar gasto»): el sheet sube sobre Inicio y la píldora de la navegación inferior **sigue marcando Inicio** (antes cambiaba a Finanzas). Escribir monto y categoría y pulsar «Guardar gasto»: el sheet sale hacia abajo con la misma animación que al cerrarlo con la × (nada de corte seco), te quedas en Inicio en la misma posición de scroll, las cifras de «Disponible»/resumen ya muestran el gasto sin parpadeo, y el toast «Gasto guardado. Deshacer» aparece sobre Inicio; «Deshacer» borra el movimiento y las cifras vuelven. Repetir con «Guardar y añadir otro»: el sheet se queda abierto sobre Inicio, el monto queda enfocado con el teclado numérico y la cuenta/fecha se conservan; cerrar después con la × sin datos no pide confirmación. Desde Finanzas (Resumen y botón del header en escritorio): abrir y guardar igual — el sheet sale animado sobre Finanzas, el toast se ve por encima del sheet y la pestaña (Resumen/Movimientos) no cambia. Cerrar con datos escritos (×, fondo o arrastre de la muesca) sigue pidiendo confirmación y descartando el borrador; al reabrir, el formulario sale limpio (gasto, fecha Hoy, monto vacío). Transferencia: guardar una transferencia desde Inicio deja los saldos de ambas cuentas actualizados al volver. Borrar un movimiento desde Finanzas: su toast «Movimiento eliminado. Deshacer» sigue apareciendo y restaurando. Con «Reducir movimiento»: abrir/cerrar/guardar es fundido sin desplazamiento y el toast sigue sin barra de progreso.
- **Plan 07 (baseline móvil nativo + hover gateado)**: solo verificable en iPhone real (el emulador no reproduce nada de esto). Tocar un `<select>` (cuenta, mes): sin flash gris de tap. En «To do», tocar llama (fijar actual), lápiz (editar), borrar y «Desvincular»: ningún color de hover queda pegado tras el tap, y la presión se sigue hundiendo bajo el dedo; en escritorio con ratón, el hover de esos controles sí responde. Mantener pulsado un chip, una pestaña de la barra inferior y la muesca del sheet: no se selecciona texto ni aparece el callout de iOS; mantener pulsado dentro de un input de nota y seleccionar/copiar texto sigue funcionando igual que antes. Arrastrar hacia abajo desde el principio de una lista larga en Inicio/Finanzas: sin pull-to-refresh ni rubber-band de página, pero el scroll normal sigue fluido — incluido cuando el dedo empieza sobre una fila, un chip o una pestaña. Con el sheet abierto: el scroll interno sigue contenido (el fondo no se mueve) y la muesca sigue arrastrándose para cerrar, agarrable a mitad de la entrada y con flick, como en el Plan 03. Desplazar horizontalmente las pestañas de Finanzas y los filtros de «To do» empezando sobre un chip: la franja se desplaza igual. Girar a landscape y guardar un gasto: el toast respeta el borde del notch sin quedar bajo la muesca. Abrir el registro rápido y tocar el monto: el teclado numérico aparece sin zoom ni salto extraño del layout (confirmar en hardware y anotar el resultado aquí).
- **Plan 06 (salida del toast)**: en iPhone, en Finanzas, guardar un gasto y observar el toast con «Deshacer»: entra desde abajo y, a los ~6 s, **se funde hacia abajo en ~150 ms** en vez de desaparecer de golpe, con la barra de progreso llegando a cero en sincronía. Pulsar `×`: misma salida suave. Pulsar «Deshacer»: la acción se ejecuta al momento, sin esperar 150 ms, y el gasto vuelve a aparecer. Mantener el toast pulsado a punto de expirar y soltar: no sale hasta cumplir el tiempo que quedaba, y entonces sale suave. Guardar otro gasto enseguida con «Guardar y añadir otro»: el toast anterior se reemplaza sin fantasmas ni parpadeos. Pulsar la `×` nada más aparecer el toast: debe salir igual (si se nota un tirón al cortarse la entrada, reportarlo). Con «Reducir movimiento»: la salida es solo fundido, sin bajar.
- **Plan 05 (fundido de color del acento y del presupuesto)**: en iPhone, en «Más», tocar cada franja (Automático/Mañana/Tarde/Atardecer/Noche): el botón primario del resto de pantallas, el FAB y el propio chip cambian fundiendo el color en ~200 ms, sin parpadeo ni salto de un frame; el chip de franja se sigue hundiendo suave al pulsarlo, igual que los demás. Dejar la app abierta al cruzar una frontera horaria (o volver del fondo justo tras cruzarla): el acento se funde, no salta. En el registro rápido, tocar chips de categoría varias veces seguidas: el seleccionado cambia **al instante**, igual que antes (no se fundió el `.chip` general). En Presupuesto, registrar gastos hasta cruzar el 80 % y hasta exceder el límite: la barra crece y vira a ámbar/rojo fundiendo el color en ~200 ms, no de golpe. En «To do», cambiar la franja desde «Más» y volver: el punto de estado, el distintivo «Actual», el contador «N pomodoros» y el icono «Foco del día» en Inicio funden su color en ~200 ms. Al iniciar un foco, el punto de estado pasa al color de acento en ~150 ms y se queda quieto (sin pulso mientras corre). Con «Reducir movimiento»: botones, chips de franja y barra de presupuesto cambian sin fundido de color ni movimiento (solo opacidad al pulsar); el resto de acentos de «To do» puede seguir fundiendo el color, sin desplazamiento.
- **Plan 04 (reduced-motion por superficie y splash)**: en iPhone con «Reducir movimiento» activado (Ajustes → Accesibilidad → Movimiento → Reducir movimiento). Abrir la app en frío (y en modo avión): la splash no pulsa y sale con fundido limpio. Cambiar de pestaña (Inicio ↔ Finanzas ↔ «To do» ↔ Más) varias veces: nada se desplaza, pero la píldora indicadora de la pestaña activa sí se funde. Abrir/cerrar el sheet de registro con `+`: fundido sin deslizamiento, y se puede cerrar igual (muesca, fondo, `×`). Pulsar botones y chips (Guardar, chips de categoría, `×`, FAB): baja la opacidad a ~.75 sin encogerse ni desplazarse. Guardar un gasto y ver el toast: aparece sin barra de progreso inferior y sigue cerrándose solo a los ~6 s. En «To do»: marcar/desmarcar una tarea y pulsar llama/lápiz/borrar y «Desvincular» — opacidad sin encoger la casilla ni los botones. La barra de presupuesto cambia de valor sin animación de crecimiento. Con VoiceOver en «To do»: iniciar un foco y dejar correr el reloj varios segundos — los dígitos no se anuncian cada segundo; al pausar, completar o saltar, «Pausado»/«Completado»/la nueva etiqueta se anuncia una sola vez. Apagar «Reducir movimiento» y repetir el recorrido: todo vuelve a animarse como antes (este plan no cambió el camino normal).
- **Plan 03 (sheet simétrico y por velocidad)**: en iPhone real (Safari ≥ 17.4; si es anterior, reportarlo antes de seguir). Abrir el registro rápido con `+`, el sheet de tarea con «Nueva tarea» (`TaskSheet`) y el de ajustes con el engranaje del Pomodoro (`PomodoroSettingsSheet`), y en los tres agarrar la muesca **durante** la entrada: el sheet sigue al dedo desde el primer momento, sin saltar a abierto ni quedarse esperando a que termine la entrada. Soltarlo a mitad de la entrada sin arrastrar: debe volver a su sitio y terminar de abrirse. Cerrar con la `×` a mitad de la entrada: sale desde donde está, por el mismo camino por el que entró, y el fondo se funde al mismo ritmo (nada desaparece antes). Agarrar el sheet mientras se cierra (tras la `×`) y tirar hacia arriba: se detiene y vuelve a abrirse. Flick rápido y corto hacia abajo (~30–40 px): cierra. Arrastre lento de ~40 px soltando quieto: vuelve a su sitio enseguida, sin quedarse congelado. Arrastre lento de ~100 px: cierra por distancia como siempre. Tocar la muesca sin moverla sigue cerrando, y arrastrar hacia arriba no mueve el sheet (sin rubber-band, como estaba). Con datos escritos, cerrar con la `×`, el fondo o el arrastre sigue pidiendo confirmación y no los pierde por accidente. En `TaskSheet`, el auto-focus del título a los 50 ms no debe cortar la entrada ni provocar un salto del teclado; si se nota, parar y reportar (no improvisar). Con el Pomodoro corriendo, abrir/cerrar sus ajustes no altera los dígitos: solo se mueve el sheet. Con «Reducir movimiento», abrir/cerrar es un fundido sin desplazamiento y se puede cerrar igual.
- **Plan 02 (entrada de página)**: en iPhone, alternar Inicio → Finanzas → «To do» → Más → Inicio unas diez veces: la pantalla de destino no debe desplazarse, solo un fundido breve (~150 ms). Hacer spam de toques en la barra inferior: ninguna pantalla debe rebotar ni retrasar su título. Entrar a «To do» varias veces: el título no sube y el reloj del Pomodoro no salta de ancho (`tabular-nums`). Con «Reducir movimiento», el fundido debe ser imperceptible.
- **Plan 08 (presión en filas de tareas)**: en iPhone, en «To do», marcar/desmarcar rápido una tarea diez veces: la casilla debe hundirse suave (~150 ms) y el check/tachado cambiar al soltar sin retraso ni toques perdidos. Pulsar llama (fijar actual), lápiz (editar) y borrar: mismo hundimiento, con el distintivo «Actual» y el fondo de la fila apareciendo sin desplazamiento. Con un foco corriendo, pulsar «Desvincular»: se hunde igual y nada más se mueve en pantalla. Con «Reducir movimiento» activo, la presión baja la opacidad sin encoger.
- **Plan 01 (presión y FAB)**: en iPhone o preview a 390 px, pulsar repetidamente un chip de categoría del sheet de registro, la `×` de cerrar y el FAB `+`: chip y `×` deben hundirse suave (~150 ms) igual que «Guardar gasto», sin salto seco. Ir a «Más» y volver a Inicio: el FAB entra fundido/escalando una sola vez; Inicio ↔ Finanzas no lo repite. En «To do», el engranaje del Pomodoro y los chips de modo/filtro/prioridad/fecha deben hundirse igual, con el color seleccionado inmediato. Con «Reducir movimiento» activo, el FAB aparece sin animación y la presión se sigue notando.
- En iPhone y PC: verificar los nuevos iconos en la barra de navegación (Inicio con LayoutDashboard, Finanzas con Wallet, Más con Ellipsis). Confirmar que el estado activo se distingue nítidamente sin depender solo del color (píldora indicadora visible en móvil, texto en negrita y opacidad completa). Verificar que el área táctil responde cómodamente (mínimo 44×44 px) y que la barra inferior respeta la safe area del iPhone sin solapar con la barra de inicio ni con el FAB.
- En iPhone y PC: abrir la app (en frío o recargando) y verificar que aparece de inmediato la pantalla splash con fondo negro (#050505), el logo blanco centrado pulsando suavemente, sin parpadeos, y desaparece con un fade suave (~250 ms) revelando la interfaz una vez montada la app.
- En iPhone con "Reducir movimiento" activado: confirmar que el logo no pulsa y la transición de salida es limpia.
- En iPhone en modo avión / sin conexión: verificar que la pantalla de carga se muestra y funciona de forma idéntica gracias a estar inline en el HTML.
- En PC (≥1024px): confirmar que la barra lateral con el logo blanco y el menú Inicio/Finanzas/Más se ve (regresión corregida en `36b539b`); y que no aparece header sobre el contenido.
- En iPhone (390px): confirmar un solo header con el logo y que la barra inferior no se duplique; girar a landscape y repetir.
- En iPhone sin conexión: abrir la app y verificar que el logo sigue visible (precache del SW) tras haberla usado con conexión antes.
- En iPhone y PC, crear, editar y archivar cuentas; comprobar que el saldo responde a ingresos, gastos y transferencias.
- Registrar un gasto desde Finanzas: monto, categoría, cuenta, fecha Hoy/Ayer/Otra y nota; usar "Guardar y añadir otro" y "Deshacer".
- Probar una transferencia entre dos cuentas y un saldo inicial negativo de tarjeta.
- Crear movimientos en dos días y meses distintos; revisar subtotal diario, selector de mes, búsqueda y los filtros de categoría, cuenta y tipo.
- Editar un movimiento y borrarlo; usar Deshacer para comprobar que vuelve a aparecer y afecta de nuevo el saldo.
- Repetir lo anterior sin conexión y cerrar/abrir la app para confirmar la persistencia local.
- En iPhone: tocar chips de categoría/fecha dentro del sheet y verificar que no se envía nada; solo "Guardar" envía.
- En iPhone: con el sheet abierto, intentar desplazar el fondo (debe quedar fijo) y hacer scroll dentro del sheet sin que el fondo se mueva.
- En iPhone: arrastrar la muesca hacia abajo para cerrar; pasar el umbral cierra, soltar antes vuelve; tocar la muesca o el fondo cierra; con datos escritos debe pedir confirmación y no perderlos por accidente.
- En iPhone: verificar que el aviso con Deshacer desaparece a los ~6 s, con la barra que se vacía; mantenerlo presionado lo pausa; un aviso nuevo reemplaza al anterior.
- En iPhone: "Guardar y añadir otro" debe dejar el monto enfocado con teclado numérico, scroll arriba y cuenta/fecha conservadas.
- Desde Inicio, "Agregar gasto" abre el sheet de registro directamente (en móvil, con el FAB abajo a la derecha).
- En iPhone: comprobar que el FAB queda al alcance del pulgar y que el padding inferior de las pantallas deja ver el final de cada lista.
- Guardar un gasto desde Inicio y confirmar que se queda en Inicio sin salto brusco, el movimiento aparece actualizado en Inicio y el toast con «Deshacer» se ve también allí (desde el 13-dic el sheet vive en `App`; ver el bloque «Registro rápido sobre la pantalla actual»).
- Con "Guardar y añadir otro", ver que el toast aparece por encima del sheet y que sus botones se pueden tocar.
- Con "Reducir movimiento" activado en iOS, verificar que las animaciones son mínimas y el aviso sigue cerrándose solo a los 6 s.
- En iPhone y PC, cambiar el día de inicio del período (incluido 29, 30 y 31) y verificar que Movimientos y Presupuesto muestran el mismo rango de fechas.
- Definir presupuesto total y de categoría, probar el aviso ámbar al 80 %, el rojo al superar el límite y un límite de $0. Copiar el período anterior y verificar los importes.
- **Fase 4 (Tareas + Pomodoro)**:
  - En iPhone y PC: navegar a la pestaña "To do" (4.ª pestaña con icono `ListTodo`). Verificar que en móvil se ve el Pomodoro arriba y la lista de tareas abajo con scroll suave; en PC (≥1024px) se distribuyen en 2 columnas lado a lado.
  - En "To do": pulsar "Nueva tarea" y verificar el autofocus en el título, chips de 3 prioridades (Baja, Media, Alta), selector de fecha (Hoy, Mañana, Sin fecha, Otra) y toggle "Fijar como tarea actual".
  - Marcar una tarea como actual (icono de llama o desde el sheet) y verificar que aparece de inmediato en la cabecera del Pomodoro y en la tarjeta "Foco del día" en la pantalla de Inicio.
  - En Inicio: tocar "Iniciar foco" en la tarjeta de tarea actual y verificar que redirige a "To do" con la tarea lista.
  - En Pomodoro: iniciar un foco de 25m, pausar, saltar fases y verificar transiciones a descanso corto (5m) y largo (15m tras 4 ciclos: `● ● ● ●`).
  - En Pomodoro: abrir ajustes con el engranaje (⚙), cambiar duraciones y el switch de auto-start de descansos; comprobar persistencia tras recargar.
  - En iPhone: bloquear la pantalla durante un foco activo o cambiar de app y volver 1 minuto después; verificar que el reloj no se desfasó y muestra el tiempo real restante por marcas de tiempo.
  - En Pomodoro: dejar que termine un foco (o simularlo en ajustes con 1 min) y verificar que suena el tono sintético de dos notas (~587Hz -> ~880Hz) sin descargas de archivos.
  - En Tareas: marcar tareas como completadas (tachado y filtro "Completadas"), editarlas con el lápiz y borrarlas lógicamente con el diálogo de confirmación. Comprobar que los pomodoros completados incrementan el badge de la tarea.
