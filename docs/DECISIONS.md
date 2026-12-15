# Decisiones del proyecto

## Fase 1B

- Los iconos de PWA se generan con `@vite-pwa/assets-generator` desde `public/logo-white.svg`, con un fondo `#050505` incorporado al SVG y padding cero para conservar el tamaño de marca dibujado; el PNG maskable mantiene el logo centrado en la zona segura.
- Se generan iconos PNG de 192×192, 512×512, maskable 512×512 y Apple touch 180×180. El manifest incluye los dos tamaños estándar y el maskable; `index.html` enlaza el icono de Apple.
- `VITE_BASE` permite cambiar la subruta de Vite; su valor predeterminado es `/DashBoardPersonal/`, correspondiente al repositorio de GitHub Pages.
- GitHub Pages se construye y publica mediante GitHub Actions al hacer push a `main` o iniciar el workflow manualmente.
- La instalación de `sharp` necesita su script de instalación permitido para ejecutar el generador de iconos.

## Fase 2A-1

- Dexie sube de la versión 1 a la 2. La migración agrega la tabla `accounts` e índices para las cuentas de origen y destino de un movimiento, sin transformar ni borrar registros existentes.
- Una transferencia es un solo `Transaction` de tipo `transfer`: resta de `accountId`, suma a `transferAccountId` y no entra en totales de ingreso ni gasto. Los movimientos v1 siguen siendo válidos porque los campos de cuenta son opcionales.
- Las cuentas tienen `openingBalanceCents` y `archived`; el saldo se calcula únicamente con esa apertura y movimientos activos. Un saldo negativo es válido, en especial para tarjetas.
- No se agregaron dependencias: Dexie y Vitest ya cubren la migración y las pruebas de la lógica financiera.

## Fase 2A — pulido de Finanzas

- El aviso con Deshacer (toast) se cierra solo a los 6 s y se reemplaza (no se apila); se pausa mientras el usuario lo mantiene presionado. El tiempo vive en `src/lib/toast.ts` y la barra de progreso usa `transform: scaleX`.
- Cerrar el sheet de registro con muesca arrastrada, toque en la muesca o toque en el fondo pasa por una protección: si hay monto o nota escritos, se pide confirmación con `window.confirm` (nativo, offline, sin dependencias). Si se descarta, el borrador se limpia.
- El bloqueo de scroll del fondo usa `position: fixed` sobre `body` con la posición restaurada al cerrar, porque `overflow: hidden` no basta en Safari iOS.
- "Agregar gasto" en Inicio abre el sheet de registro: el estado del sheet se elevó a `App` (en lugar de un contexto) por ser lo más simple.

## Fase 2B-1

- El día de inicio del período es una preferencia local pequeña (`dashboard-finance-period-start-day`), por lo que se guarda en `localStorage` como la preferencia de color; no es un dato sincronizable.
- La clave `month` de un presupuesto identifica el mes en que inicia el período. Si se elige el día 29, 30 o 31, cada período comienza en el último día disponible de ese mes.

## Pulido visual móvil (13-nov)

- FAB de 56px abajo a la derecha para "Agregar gasto" en móvil (≤1023px), color de acento y sin sombra; en escritorio se conserva el botón del header junto a la side nav. Decisión de gusto confirmada por el usuario frente a otras opciones (solo botón de header, o FAB más grande con etiqueta).
- El hexágono de marca se usa como decoración de fondo solo en el bloque "Disponible." de Inicio; no se repite en Finanzas para no competir con la cifra. Confirmado por el usuario.
- Aire superior de las pantallas en ≤420px: título a 1.9rem del borde (antes 2.8rem), decidido tras verlo en el navegador.
- Comportamiento tras guardar (elección literal del usuario): "Guardar gasto" vuelve a la pantalla de origen (Inicio); "Guardar y añadir otro" se queda en Finanzas con el sheet abierto.
- Disponible negativo se tiñe rojo (`--color-expense`); el copy "Sin margen para este periodo." ya existía y se mantiene.
- Los avisos de límite comunican con palabras, no solo con color: "Quedan $X. Cerca del límite." (ámbar) y "Superaste el límite por $X." (rojo), legibles también sin distinguir el color.
- Mayúscula solo inicial en la fecha del día de Movimientos ("Viernes, 13 de noviembre") en lugar de capitalizar cada palabra.
- Archivar una cuenta pide confirmación con `window.confirm` (nativo, offline, sin dependencias), igual que el descarte de borradores del sheet.
- Tema de gusto abierto (sin decidir): la densidad de los filtros de Movimientos en móvil ocupa buena parte de la pantalla a 390px. Opción futura si molesta: colapsarlos tras un botón "Filtros".

## Nuevo logo de marca (17-nov)

- `public/nuevos-logos/` conserva los originales y es la única fuente de los logos. `npm run generate-pwa-assets` los copia a `public/logo-white.svg` y `public/logo-black.svg` y regenera los iconos con `sharp`.
- La UI usa el logo blanco porque todas las superficies de la app son oscuras. El logo negro queda disponible para una futura superficie clara (`--color-soft`), eligiendo siempre por contraste y no por la hora.
- Los iconos PWA son opacos con fondo `#050505`: 192 y 512 a sangre, maskable 512 con el logo al 80 % central y apple-touch 180 al 90 %. El favicon es SVG con respaldo PNG de 32 px.
- El hexágono decorativo pasó a octágono para acompañar el símbolo circular del logo nuevo.

## Fase 4 — Tareas + Pomodoro ("To do") (23-nov)

- La 4.ª pestaña de navegación principal se llamará literalmente **"To do"** (en `BottomNav` para móvil y en `SideNav` para escritorio), comunicando de forma directa la combinación de lista de tareas y Pomodoro timer.
- La pantalla "To do" unifica el Pomodoro en la parte superior y la lista de tareas en la parte inferior.
- La configuración del temporizador (minutos de foco, descansos y la opción de auto-start) se abre mediante un botón con **icono de engranaje (⚙)** situado en la cabecera del timer en la propia pantalla, desplegando un sheet inferior liviano.
- Tres niveles de prioridad para tareas: **Baja**, **Media** y **Alta** (`'low' | 'medium' | 'high'`).
- El feedback sonoro al concluir sesiones de foco o descanso es sintético, generado en código mediante **Web Audio API** (0 KB, sin descargas, sin dependencias, 100% offline).
- Transición al descanso configurable: inicio manual por defecto para no correr el descanso si el usuario no está frente al dispositivo, con opción `autoStartBreaks: true` configurable desde el engranaje.
- Suspensión de audio en iOS Safari con pantalla apagada: aceptada para la v1 (el temporizador se utilizará sobre todo en PC y en celular con pantalla encendida o tiempo de espera indefinido). El evento `visibilitychange` actualiza el reloj de inmediato al volver a la app.

## Registro rápido sobre la pantalla actual (13-dic) — sustituye la decisión de "Pulido visual móvil" sobre el comportamiento tras guardar

- El sheet de registro rápido se abre **sobre la pantalla actual** (Inicio o Finanzas) sin navegar: el estado del sheet y el formulario viven en `App` (`QuickEntrySheet` montado en la raíz), no dentro de `FinancePage`. Al abrir, cerrar o guardar ya no hay cambio de ruta, remontado de pantallas ni salto de scroll.
- "Guardar gasto" cierra el sheet con la **misma animación de salida** que la ×, el fondo o la muesca (cierre programático del `Sheet` vía `SheetHandle.close()`), y la app se queda en la pantalla de origen. "Guardar y añadir otro" deja el sheet abierto sobre la pantalla actual conservando tipo, cuenta y fecha, con el monto enfocado.
- El toast con «Deshacer» es único y vive en `App`: se ve también guardando desde Inicio (desaparece el tradeoff documentado el 13-nov). Los avisos de Movimientos y Presupuesto pasan por el mismo toast (`onToast` de `FinancePage`).
- Sin elevar los datos de Finanzas a `App`: esta solo carga cuentas/categorías/movimientos para el formulario y sube una clave de refresco (`refreshKey`) tras guardar/deshacer; Inicio y Finanzas recargan con ella sin remontar. Al cerrar, el formulario se restablece (gasto, hoy) para que la próxima apertura no herede tipo ni fecha del uso anterior.

## Cierre de Finanzas F2 — IDs fijos y Categorías (14-dic)

- Las cuentas y categorías iniciales usan UUID fijos escritos como constantes en `src/db/seed.ts` (`DEFAULT_ACCOUNT_SEEDS`, `DEFAULT_CATEGORY_SEEDS`). Así, una base nueva ya nace con los IDs que Supabase esperará en la fase 3 y no se duplica al sincronizar.
- La migración v3 → v4 identifica los datos iniciales antiguos por su nombre (y tipo, en categorías), porque las versiones previas no tenían otra marca. Copia el registro al ID fijo, reescribe todas las referencias y borra únicamente el duplicado antiguo. Si el ID fijo ya existe, gana ese registro. Es la única señal fiable sin una pantalla de categorías previa.
- Archivar una categoría usa `deletedAt` (borrado lógico) y se puede restaurar. El registro rápido y los filtros solo ven categorías activas; Movimientos y su editor ven todas, para que el historial conserve el nombre de una categoría archivada.
- Los nombres duplicados se rechazan por tipo comparando sin mayúsculas, acentos de teclado ni espacios repetidos, e incluyendo las archivadas. Así, restaurar una categoría nunca crea dos activas con el mismo nombre; la sección de archivadas permite ver el conflicto y restaurar.
- Categorías es una ruta interna (`categories`) abierta desde «Más», no una quinta pestaña: a 390px la navegación inferior mantiene cuatro destinos y resalta «Más» mientras se edita.

## Cierre de Finanzas F3 — «Me deben» (15-dic)

- Un **préstamo** es un `expense` normal con `debtorName`, cuenta de origen y la categoría del sistema **Prestado**. No se crea una tabla aparte: los abonos son `debtPayment` con `debtId`, así el historial, los filtros y la sincronización de la fase 3 usan el mismo modelo. `EntryType` excluye `debtPayment`, de modo que el registro rápido y el editor genérico siguen ofreciendo solo Gasto / Ingreso / Transferencia.
- Dexie sube a `version(5)` solo para indexar `debtId`; no transforma datos. `Prestado` se siembra al abrir con el ID fijo `d0c00000-0000-4000-8000-000000000007` y `sortOrder` 6. Es una categoría del sistema **no archivable** desde Categorías (sí renombrable), porque los préstamos dependen de ella.
- Prestar descuenta la cuenta elegida y cuenta como gasto del período, presupuesto total incluido. Un abono devuelve el dinero a la cuenta elegida, **no** cuenta como ingreso y reduce el gasto efectivo del período en que se prestó. Si el abono cae en otro período, Resumen y Presupuesto muestran el mismo aviso de ajuste (`debtAdjustmentCents`) para que las cifras no se contradigan.
- El subtotal diario de Movimientos es la suma aritmética de las filas visibles: un abono suma con `+`. Los **Ingresos** nunca incluyen abonos, y el saldo de las cuentas sigue siendo flujo real de caja.
- «Me deben» vive dentro de **Resumen**, sin quinta pestaña: total pendiente siempre visible y, por deuda, quién, cuánto falta, lo pagado, desde cuándo y nota. Se puede abrir el detalle, abonar, editar y borrar.
- No se puede abonar más de lo pendiente (`maxPaymentCents`, que devuelve 0 para una deuda perdida y excluye el abono en edición). Un préstamo no se puede borrar mientras tenga abonos activos; primero se borran los abonos. Tampoco se puede bajar el monto por debajo de lo ya abonado ni poner una fecha posterior al primer abono.
- **Dar por perdida** una deuda escribe `writtenOffAt` en el préstamo, sin crear movimientos ni mover saldos: la deuda sale del total pendiente y pasa al bloque «Perdidas», conservando el gasto y los abonos. Mientras está perdida queda congelada (sin abonar ni editar el préstamo o sus abonos) y se puede reactivar. La acción se deshace desde el toast.
- Las deudas anteriores a F3 no se importan ni se migran: el módulo empieza vacío. Si se cobra dinero prestado antes de F3, se registra como ingreso normal.
- Sin dependencias nuevas; todo sigue local en Dexie y funciona sin conexión.
