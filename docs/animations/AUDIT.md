# Auditoría de animaciones — Dashboard personal (solo lectura)

- **Rama auditada**: `main` @ `e5662b0` («Copias del logo en desuso»).
- **Rama de trabajo al iniciar**: `Pomodoro` @ `89246aa` (no `feature/pomodoro`; ese nombre no existe en el repo).
  El módulo Tareas + Pomodoro (4B–4D) vive ahí sin mergear y **no** fue auditado. El solape de cada plan con esa rama va anotado al final.
- **Método**: `improve-animations` (categorías 1–8 de su AUDIT.md) → `find-animation-opportunities` (gate de 4 preguntas) → `mobile-native` (solo detección, sin arreglos en esta sesión).
- **Alcance**: splash de `index.html`, navegación inferior/lateral, pestañas de Finanzas, sheet de registro rápido (botón `+`),
  barras de presupuesto, toast con Deshacer, transición de color por franja horaria (`data-tone`) y feedback de presión.
- **Restricciones aplicadas** (pedidas + `DESIGN.md` §7, que gana sobre cualquier skill): solo `transform`/`opacity`,
  nada de `transition: all`, sin librerías nuevas (CSS puro), acciones de alta frecuencia instantáneas o casi,
  `prefers-reduced-motion` respetado, identidad sobria sin rebotes.

## Recon

| Hecho | Evidencia |
|---|---|
| Stack de motion: CSS puro en un solo archivo; sin librería de animación | `src/styles/index.css` (196 líneas); `package.json` sin GSAP/Motion/Spring |
| Único token de easing del proyecto | `--ease-out: cubic-bezier(0.16, 1, 0.3, 1)` en `index.css:15` y `DESIGN.md:25`. Es un ease-out fuerte, cercano al `0.23,1,0.32,1` de la skill; **es decisión de `DESIGN.md`, no se propone cambiarlo** |
| Duraciones existentes | 1 ms (reduced-motion global), 150 ms (presión/indicador), 200 ms (página, toast, cierre de sheet, barras), 220 ms (entrada de sheet), 250 ms (fade de splash), 1,4 s (pulso de splash), 6 s `linear` (progreso del toast) |
| La splash duplica el bezier a mano | `index.html:29` y `:56` repiten `cubic-bezier(0.16, 1, 0.3, 1)` porque el CSS inline va antes que `@theme`; inevitable, pero sin referencia cruzada |
| Personalidad | Dashboard sobrio «de constructor» (`DESIGN.md` §1, §7 dial bajo). Ningún bounce/spring en `main` — correcto, no se propone ninguno |

### Mapa de frecuencia (define la severidad)

| Superficie | Frecuencia | Tratamiento correcto |
|---|---|---|
| Navegación inferior (Inicio/Finanzas/Más) | Decenas/día | Instantánea o casi; la píldora actual (150 ms) ya está en ese régimen |
| Pestañas de Finanzas | Decenas/día | Instantánea — hoy lo es; **no animar** (ver Rechazados) |
| Chips de categoría/tipo/fecha en el registro rápido | Decenas por sesión de registro | Cambio de color instantáneo correcto; solo falta que la presión no sea un salto seco |
| Botón `+` (FAB) → sheet | Cada gasto registrado | Entrada/salida estándar de sheet (excepción documentada hasta 500 ms en la skill; `DESIGN.md` §7 la acota a 150–250 ms y manda) |
| Toast con Deshacer | Ocasional (cada guardado) | Estándar, con salida por el mismo borde |
| Barras de presupuesto | Al cambiar datos o de pestaña | Transición al cambiar el valor; sin animación de entrada decorativa |
| Cambio de franja (`data-tone`) | 4 veces/día + manual en Más | Transición corta ≤400 ms solo en pocos elementos (`DESIGN.md` §4) |
| Splash | 1 por apertura en frío | Pulso de carga ya decidido en `HANDOFF.md`; no reabrir |

## Hallazgos (ordenados por leverage: impacto ÷ esfuerzo)

| # | Severidad | Categoría (skill) | Lugar | Hallazgo | Fix |
|---|---|---|---|---|---|
| F1 | HIGH | Propósito y frecuencia | `index.css:40,190` | Cada cambio de pestaña de navegación reproduce `page-enter` (200 ms, opacidad + `translateY(8px)`): movimiento en la acción más frecuente de la app | Entrada solo-opacidad a 150 ms. Plan 02 |
| F2 | HIGH | Interruptibilidad / físico | `index.css:71-76,191-192`; `Sheet.tsx:4-5,73-103`; `lib/sheet.ts:14-18` | La entrada del sheet es `keyframes` de 24 px en 220 ms (no interrumpible: el dedo no lo mueve durante la entrada) y la salida es `translateY(100%)` en 200 ms; el backdrop cierra en 150 ms (desincronizado); el arrastre cierra solo por distancia (≥72 px o 18 % de la altura), sin velocidad | Entrada/salida por transición con `@starting-style` desde `translateY(100%)`, 250 ms simétricos, backdrop sincronizado, cierre por velocity > 0,11 px/ms. Plan 03 |
| F3 | MEDIUM | Físico / feedback | `index.css:45-46,52,62,65,88` | `.icon-button` y `.chip` tienen estado `:active` pero **ninguna `transition`** (salto seco), mientras `.button` transiciona 150 ms. El FAB no tiene animación de aparición al montar | Añadir la misma transición de 150 ms a ambos y un `fab-in` de 150 ms. Plan 01 |
| F4 | MEDIUM | Accesibilidad | `index.css:196`; `index.html:49-58` | El reduced-motion global fuerza `animation/transition-duration: 1ms !important` en todo: elimina también el feedback de opacidad/color que sí debería quedar. La splash, en cambio, conserva su fade de 250 ms — comportamiento contradictorio entre pantallas | Bloque reducido por selectores: quitar movimiento, conservar opacidad a 150 ms. Plan 04 |
| F5 | MEDIUM | Cohesión / cambios bruscos | `index.css:45,63,88,153-154`; `DESIGN.md:61` | `DESIGN.md` §4 permite transición de color ≤400 ms en pocos elementos, pero hoy ningún consumidor de `--accent` la tiene salvo la píldora de nav (`:84`). Al cambiar la franja (manual o al cruzar la hora con la app abierta) toda la interfaz salta de color en un frame; igual la barra de presupuesto cambia de color de golpe a mitad de crecer | `background-color` 200 ms en 4 reglas concretas (botón, FAB, chips de Más, barra). Plan 05 |
| F6 | LOW | Cohesión | `index.css:152-154` | La barra de presupuesto transiciona `transform` al cambiar el valor (correcto), pero el color de estado (`--warning`/`--exceeded`) salta instantáneo | Incluido en el Plan 05 |
| F7 | MEDIUM | Interruptibilidad / teletransporte | `index.css:183,188-189`; `Toast.tsx:22,37` | El toast entra desde abajo (200 ms) pero **desaparece sin salir**: al cumplirse los 6 s o pulsar `×` se desmonta a opacidad plena | Estado `leaving` con salida de 150 ms por el mismo borde (solo cierre automático y `×`; «Deshacer» sigue inmediato). Plan 06 |
| F8 | LOW | Rendimiento / cohesión | `index.html:29,36-37,56`; `lib/splash.ts:5` | `will-change: transform, opacity` permanente en el logo de splash (innecesario: la animación infinita ya lo promueve), transición duplicada dentro del bloque reduced-motion, y la duración de fade de 250 ms vive en dos sitios (`index.html:29` y `SPLASH_FADE_DURATION_MS`) sin referencia cruzada | Limpiar `will-change`, quitar la duplicada y comentar la sincronía con el token. Plan 04 |

### Detalle Antes / Después / Por qué

**F1 — Entrada de página en cada navegación.**
Antes: `.page { animation: page-enter 200ms var(--ease-out); }` con `from { opacity: 0; transform: translateY(8px) }`.
Después: `.page { animation: page-fade 150ms var(--ease-out); }` con `from { opacity: 0 }` (sin desplazamiento).
Por qué: `DESIGN.md` §7 decide que las entradas de pantalla son lo principal del motion, así que no se propone eliminar la entrada; pero 200 ms con desplazamiento en *cada* toque de la barra inferior retrasa la legibilidad de la pantalla de destino. Quitar el `translateY` y bajar a 150 ms deja el puente anti-corte sin movimiento espacial en una acción de decenas de veces al día. La sensación final («¿se nota menos?» vs «¿sigue sin saltar?») solo se confirma en el iPhone — el plan incluye ese feel-check.

**F2 — Sheet: entrada no interrumpible, salida asimétrica y cierre sin velocidad.**
Antes: entrada por `@keyframes sheet-up` (220 ms, 24 px), salida por transición a `translateY(100%)` (200 ms), backdrop de salida a 150 ms, cierre del arrastre solo si se superan `max(72px, 18% altura)` (`lib/sheet.ts:4-7`).
Después: sin keyframes — transición única de 250 ms en `transform`/`opacity`, entrada con `@starting-style` desde `translateY(100%)` y `opacity: 0`, backdrop con la misma transición de 250 ms, constantes `closeAnimationMs`/`releaseAnimationMs` a 250, y cierre además por velocidad de bajada > 0,11 px/ms (valor de la skill) con su prueba en `sheet.test.ts`.
Por qué: las transiciones se pueden interrumpir y retomar desde el estado actual (agarrar la muesca nada más abrir ya funciona en vez de esperar a que acaben los keyframes); entrada y salida recorren el mismo camino desde el borde inferior, que es de donde «viene» el sheet al pulsar el `+`; y un flick rápido y corto cierra como espera un gesto de iOS, sin bajar el umbral para arrastres lentos accidentales. `@starting-style` necesita Safari 17.4+; en versiones anteriores la entrada simplemente no anima (degradación aceptable) y la salida sigue funcionando.

**F3 — Presión sin transición en icono y chips.**
Antes: línea 46 aplica `translateY(1px) scale(.98)` al pulsar a botón, icono, chip, nav y FAB, pero solo `.button` (línea 45), `.nav-item` (80) y `.fab` (88) declaran `transition`; `.icon-button` (52) y `.chip` (62) no.
Después: ambos reciben `transition: transform 150ms var(--ease-out), opacity 150ms var(--ease-out)` (la misma del botón) y el FAB gana `animation: fab-in 150ms` desde `opacity: 0; scale(.92)`.
Por qué: hoy el `×` de cerrar el sheet y cada chip de categoría responden con un salto seco mientras el botón principal se mueve suave — inconsistencia visible justo en el flujo de registro. El FAB aparece/desaparece sin puente al entrar a Más y volver; 150 ms al montar basta y no se repite entre Inicio↔Finanzas porque no se remonta.

**F4 — Reduced-motion: de martillo global a reglas por superficie.**
Antes: `*, *::before, *::after { animation-duration: 1ms !important; transition-duration: 1ms !important; }` más `animation: none` en la barra del toast.
Después: bloque por selectores que anula el *movimiento* (animaciones de página/FAB/sheet/toast, `transform` de la salida del sheet y de `:active`, transición de la barra de presupuesto) y conserva opacidad a 150 ms como feedback de estado.
Por qué: la skill pide «menos y más suave, no cero»: con el martillo actual, quien tiene «Reducir movimiento» pierde también laconfirmación visual de qué botón pulsó o qué pestaña quedó activa. La splash ya hacía lo correcto (conservaba el fade) — el plan unifica el criterio y limpia su duplicado.

**F5/F6 — Color por franja y color de estado de presupuesto.**
Antes: `.button` transiciona solo `transform`/`opacity` (45), `.fab` igual (88), `.chip--selected` sin transición (62-63); la barra transiciona solo `transform` (152) y sus colores de warning/excedido (153-154) saltan.
Después: se añade `background-color 200ms var(--ease-out)` (y `color`/`border-color` donde aplica) en `.button`, `.fab`, `.budget-progress__fill` y solo en `.tone-options .chip` (los chips de la página Más). Los chips del registro rápido siguen instantáneos.
Por qué: el cambio de franja ocurre 4 veces/día y al tocarlo manualmente en Más; sin transición, media pantalla cambia de ámbar a azul en un frame. 200 ms está dentro del presupuesto de `DESIGN.md` §4 (≤400 ms, pocos elementos). Se excluye `.chip` general a propósito: en el registro rápido el cambio de categoría se toca decenas de veces y debe ser instantáneo; la transición de color ahí sería lag percibido.

**F7 — El toast no tiene salida.**
Antes: entra con `toast-in` (200 ms) y al expirar el temporizador de 6 s (`Toast.tsx:22`) o pulsar `×` (:37) el componente se desmonta sin transición.
Después: estado `leaving` interno; cierre automático y `×` pasan por `opacity: 0; translateY(8px)` en 150 ms antes de llamar a `onDismiss`. «Deshacer» conserva su llamada inmediata.
Por qué: desaparecer a opacidad plena es el clásico «teletransporte» que la skill marca; salir por el mismo borde por el que entró cierra la historia espacial. Se exceptúa Deshacer porque es una acción del usuario que debe ejecutarse al momento, no tras una animación.

**F8 — Splash: `will-change` permanente y duraciones duplicadas.**
Antes: `will-change: transform, opacity` en `.splash-logo` (`index.html:37`), transición de fade repetida dentro del bloque reduced-motion (:55-57), y los 250 ms del fade definidos en CSS (:29) y en `SPLASH_FADE_DURATION_MS` (`lib/splash.ts:5`) sin que ninguno referencie al otro.
Después: sin `will-change`, sin la transición duplicada, y un comentario junto al bezier indicando que replica `--ease-out` de `index.css:15`.
Por qué: `DESIGN.md` §7 limita `will-change` al momento de la animación; una animación infinita ya crea su capa. Es pulido menor, pero evita que un futuro cambio del token deje la splash desincronizada en silencio.

### Superficies revisadas y **correctas** (sin hallazgo)

- **Píldora indicadora de nav** (`index.css:84-87`): 150 ms de `transform`/`opacity`/`background-color`, `scaleX(.4→1)` desde el centro. Frecuente pero casi imperceptible — régimen correcto para navegación core.
- **Pestañas de Finanzas** (`index.css:64-66`, `FinancePage.tsx:76-83`): sin transición de contenido ni de subrayado. Instantáneo = correcto a esta frecuencia.
- **Barras de presupuesto** (`index.css:152`, `BudgetSection.tsx:63`, `lib/budget.ts:72`): `scaleX` con `transform-origin: left` y progreso clampado a `[0,1]`; la transición retargeta bien si cambia el gasto con la pestaña abierta. Sin animación de entrada al montar (el primer render ya trae el valor) — tampoco hace falta.
- **Easing**: ningún `ease-in` en UI; el único `ease-in-out` es el pulso constante de la splash (`index.html:36`), que es su uso correcto. Ningún `scale(0)`.
- **Rendimiento**: cero `transition: all`, cero animaciones de `width`/`height`/`top`/`left`/`box-shadow`, cero `backdrop-filter`/blur, cero loops `requestAnimationFrame` de motion (solo el de un frame en `dismissSplash`), cero librerías.
- **Toque en la muesca del sheet** (`Sheet.tsx:100-101`): tocar sin arrastrar cierra, decidido en `HANDOFF.md` — se respeta.
- **`Button` con `loading`** (`Button.tsx:12`, `index.css:51`): estado sin spinner animado, hoy sin ningún uso en `main` — sin hallazgo.

## Oportunidades (find-animation-opportunities)

Gate aplicado a cada candidata: frecuencia → propósito → velocidad → función. Solo sobreviven estas 4; el resto está en Rechazados.

| # | Lugar | Hoy | Propósito | Frecuencia | Movimiento sugerido |
|---|---|---|---|---|---|
| O1 | `Toast.tsx:22` | El toast desaparece de golpe a los 6 s | Evitar un cambio brusco | Ocasional | Salida 150 ms `opacity` + `translateY(8px)`, `var(--ease-out)`, por el mismo borde de entrada → **Plan 06** (es F7) |
| O2 | `Sheet.tsx` + `lib/sheet.ts` | Entrada por keyframes no interrumpible; cierre solo por distancia | Consistencia espacial + feedback de gesto | Ocasional (cada registro) | Transición simétrica 250 ms con `@starting-style` + velocity > 0,11 px/ms → **Plan 03** (es F2) |
| O3 | `index.css:47,88,152` | El acento cambia de golpe en toda la UI | Evitar un cambio brusco | Raro (4 cruces/día + manual) | `background-color 200ms var(--ease-out)` en 4 reglas → **Plan 05** (es F5/F6) |
| O4 | `App.tsx:73` (FAB) | El botón `+` aparece/desaparece sin puente al entrar/salir de Más | Consistencia espacial | Ocasional | `fab-in` 150 ms desde `opacity:0; scale(.92)` → **Plan 01** (es parte de F3) |

### Candidatas rechazadas en el gate

- **Indicador de nav deslizante (FLIP) entre destinos** (`Navigation.tsx:26-41`) — **Rechazada: frecuencia.** Navegación core, decenas de veces/día; la píldora actual ya da la confirmación suficiente en 150 ms. Un morph exigiría medición y JS por toque.
- **Crossfade/slide del contenido al cambiar de pestaña de Finanzas** (`FinancePage.tsx:77-83`) — **Rechazada: frecuencia.** Es el cambio de pestaña del flujo principal; la restricción de esta sesión pide instantáneo o casi. El subrayado sin transición es coherente con eso.
- **Stagger de tarjetas/listas al entrar en una pantalla** (30–80 ms por elemento) — **Rechazada: propósito.** Sería decoración en pantallas de datos que se ven a diario; `DESIGN.md` §7 pide dial bajo y nada de animaciones en cascada de trabajo.
- **Contador animado / crecimiento de barras al montar Presupuesto** — **Rechazada: función.** Son cifras que se leen para decidir; contar hasta el valor retrasa la lectura. La transición de `scaleX` al *cambiar* el dato se conserva tal cual.
- **Spring físico con rebote para el arrastre del sheet** — **Rechazada: identidad + velocidad.** Pediría un loop JS o librería (contra «CSS puro» de `DESIGN.md` §7), y el rebote contradice el tono sobrio. La transición CSS de release con velocity cubre el gesto sin rebote.
- **Delight extra en la splash** (rotación, rebote del logo) — **Rechazada: decisión ya tomada.** El pulso suave está cerrado en `HANDOFF.md` (23-nov) y se ejecuta en cada apertura; no se reabre.
- **Hover con escala en botones para escritorio** — **Rechazada: función/móvil.** La app es touch-first en iPhone; además hoy no existe ningún `:hover` en `main` (ver sección móvil), y cualquier hover futuro debe ir gateado con `@media (hover: hover) and (pointer: fine)`.

**Veredicto**: el motion de `main` ya está cerca de lo correcto para un dashboard sobrio — token único, presupuestos de duración sanos, nada de layout animado. Lo que queda es de consistencia, no de cantidad: cerrar los dos momentos que hoy «teletransportan» (salida del toast, cambio de franja), hacer interrumpible la entrada del sheet y unificar el feedback de presión. El plan de mayor leverage es el **03** (sheet: es el gesto central del registro rápido) y el de menor riesgo el **01** (presión).

## Capa móvil nativa (mobile-native) — detección, sin arreglos en esta sesión

Verificado desde código — **correcto, no tocar**:

| Chequeo | Evidencia |
|---|---|
| Sin `:hover` que quede pegado tras el tap | Cero reglas `:hover` en `src/styles/index.css` de `main` (solo `:active` y `:focus-visible`) |
| Sin `100vh` | Se usa `100dvh` (`index.css:27,35,39,193`) y `82dvh` en el sheet (`:72`) |
| Sin zoom de iOS al enfocar | Todo input/select usa `.input` con `font-size: 16px` (`index.css:59`; componentes en `Input.tsx:7`, `BudgetSection.tsx:61`, `FinancePage.tsx:157,190`, `MovementsSection.tsx:76-77,121`) |
| `viewport-fit=cover` + safe areas principales | `index.html:5`; `.main` (`index.css:39`), bottom-nav (`:79`), FAB (`:88`), sheet (`:72`) y toast inferior (`:183,195`) suman `env(safe-area-inset-*)` |
| Zoom no desactivado | El meta viewport no lleva `maximum-scale` ni `user-scalable=no` (`index.html:5`) |
| `theme-color` único | `#050505` (`index.html:6`, `vite.config.ts:18`) — correcto porque la app es oscura siempre; no hay esquema claro que atender |

Huecos detectados (se listan; el arreglo queda como **Plan 07**, no ejecutado aquí):

| # | Hueco | Lugar | Por qué se nota |
|---|---|---|---|
| M1 | Sin `touch-action: manipulation` global | No existe en `index.css` | En iOS más antiguos puede aparecer el retardo de doble-tap; `width=device-width` lo evita en la mayoría de casos, pero es la línea estándar |
| M2 | Sin `user-select: none` ni `-webkit-touch-callout: none` en controles | No existe en `index.css` | Mantener pulsado un chip/etiqueta de nav puede seleccionar texto o abrir el callout de iOS — se siente «web» |
| M3 | Sin `overscroll-behavior: none` en `html`/`body` | Solo en `.sheet` (`index.css:72`) | Pull-to-refresh y rubber-band de la página en una app con scroll propio; el sheet ya está contenido y con fondo bloqueado (`Sheet.tsx:28-55`) |
| M4 | Flash de tap cubierto solo en `button, input` | `index.css:31` | Los `<select>` del registro quedan sin `-webkit-tap-highlight-color: transparent`; conviene moverlo a un único punto global |
| M5 | Toast con laterales fijos de 1rem | `index.css:183` | En landscape del iPhone, el inset lateral (~47 px) supera 1rem y el toast puede quedar bajo la zona del notch/Dynamic Island |

Requieren iPhone real (no emulador): verificar M1–M5 tras el Plan 07, el comportamiento del sheet con el teclado numérico abierto (`autoFocus` en `FinancePage.tsx:157` + sheet animándose) y si `dvh` se comporta al aparecer el teclado. Nada de esto se da por bueno desde escritorio.

## Solape con la rama `Pomodoro` (sin mergear)

La rama cambió 22 archivos respecto a `main` (`git diff --name-only main...Pomodoro`). Para cada plan:

| Plan | Archivos que toca | ¿Los cambia `Pomodoro`? | Nota de merge |
|---|---|---|---|
| 01 Presión/FAB | `src/styles/index.css` (52, 62, 88, 196) | Sí, el mismo archivo | Las líneas 52/62/88/196 están idénticas en ambas ramas; el diff de la rama toca `:79` (3→4 columnas) y añade CSS de tareas al final. Conflicto textual improbable, pero al mergear revisar `:193` (media query que en la rama suma columnas de tareas) |
| 02 Página | `src/styles/index.css` (40, 190) | Sí, el mismo archivo | Líneas 40/190 idénticas en ambas ramas. Bajo riesgo |
| 03 Sheet | `index.css` (71-76, 191-192), `Sheet.tsx`, `lib/sheet.ts`, `lib/sheet.test.ts` | `Sheet.tsx`/`sheet.ts` **no**; `index.css` sí (zonas distintas) | Riesgo bajo. Ojo: en la rama, `PomodoroSettingsSheet` presumiblemente reutiliza `Sheet` — la velocity simétrica le beneficia sin tocarlo |
| 04 Reduced-motion/splash | `index.css` (196), `index.html` | `index.html` no; `index.css` sí (otras zonas) | La rama añade en `PomodoroTimer`/`TaskItem` transiciones propias **y un `:hover` sin gatear** (`.task-item__action-btn:hover`): fuera del alcance de esta auditoría, pero al mergear conviene gatearlo; los selectores del Plan 04 no cubren esas clases nuevas |
| 05 Color tono/presupuesto | `index.css` (45, 88, 93, 152) | Sí, el mismo archivo | Líneas idénticas en ambas ramas. Bajo riesgo |
| 06 Toast | `index.css` (183, 187+), `Toast.tsx` | `Toast.tsx` no; `index.css` sí (otras zonas) | Bajo riesgo |
| 07 Baseline móvil | `index.css` (19, 26-31, 183) | Sí, el mismo archivo | Líneas idénticas en ambas ramas. Bajo riesgo |

Regla práctica: ejecutar los planes sobre `main` y mergear después, o ejecutar sobre `Pomodoro` reusando los planes tal cual (los fragmentos «antes» fueron verificados iguales en ambas ramas salvo lo anotado). En cualquier caso, un solo archivo compartido (`index.css`) concentra el riesgo: hacer los planes de uno en uno, con commit por plan.

## Orden recomendado

01 → 02 → 03 → 04 → 05 → 06 → 07 (tabla en `docs/animations/plans/README.md`). El 07 es independiente y puede adelantarse antes de la próxima ronda de pruebas en iPhone. El siguiente paso es ejecutar el **Plan 01**.
