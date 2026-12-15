# F3 — "Me deben": plan de implementación

- **Estado**: **aprobado y cerrado** (15-dic-2026). Revisión 2 aprobada; F3-A y F3-B implementadas y verificadas. Ver `docs/HANDOFF.md`.
- **Fecha**: 14-dic-2026 (revisión 2); cierre el 15-dic-2026.
- **Alcance**: registrar préstamos nuevos, abonos parciales, sección "Me deben", dar por perdida una deuda y ajuste del gasto del período del préstamo.
- **Resultado**: implementado en `80c1cae` (corrección de siembra), `51fb604` (datos y lógica) y `b45fd0d` (interfaz); el cierre documental va en el commit de F3-C.

## 1. Objetivo y aceptación

Al terminar F3 debe ser posible:

- Registrar un préstamo con monto, quién me debe, cuenta de origen, fecha y nota.
- Ver que el monto sale de la cuenta elegida y se registra como gasto en la categoría **Prestado**, incluido en el presupuesto total.
- Ver una sección **Me deben** en Finanzas con el total pendiente y, por deuda, quién, cuánto falta, cuánto se ha pagado, desde cuándo y la nota.
- Abonar parcial o totalmente, eligiendo la cuenta que recibe. El abono suma a esa cuenta, **no** cuenta como ingreso y reduce el gasto del período en que se prestó.
- Ver cada préstamo y abono en Movimientos, con su fecha real.
- Editar o borrar un préstamo o un abono y que saldo, pendiente, presupuesto y resumen se recalculen.
- No poder abonar más de lo pendiente.
- Dar por perdida una deuda pendiente: cierra la deuda, la saca del total pendiente y conserva el gasto y los abonos, sin mover saldos; se puede deshacer.
- No importar deudas anteriores a F3: solo se registran los préstamos nuevos. Si regresa dinero de una deuda vieja, se registra como ingreso normal.
- Que el subtotal diario de Movimientos, el gasto del Resumen y el presupuesto sean coherentes cuando un préstamo tiene abonos.
- Funcionar sin internet, con pruebas, lint y build en verde.

## 2. Decisiones del plan

### 2.1 Un solo registro por movimiento (sin tabla aparte de deudas)

Un préstamo será un `Transaction` de tipo `expense` con `debtorName` y categoría Prestado. Un abono será un `Transaction` de tipo `debtPayment` con `debtId` apuntando al préstamo.

Ventajas:

- Una sola fuente de verdad: editar o borrar el movimiento actualiza saldo, pendiente y presupuesto.
- Movimientos, cuentas y sincronización siguen usando la misma tabla.
- No hay que duplicar datos entre una tabla de deudas y otra de movimientos.

Coste: añadir un tipo de movimiento y una función pura que ajuste el gasto del período del préstamo. Es acotado y testeable.

### 2.2 Sección en Resumen, sin quinta pestaña

La sección **Me deben** vivirá en la pestaña **Resumen**, después de las tres cifras del resumen y antes de las alertas y los últimos movimientos. El total pendiente estará en la cabecera de la sección, fuera de los bloques colapsables de pagadas y perdidas.

Motivo: a 390px una quinta pestaña obliga a scroll horizontal y esconde el destino. Resumen es la pestaña inicial de Finanzas, así que el total se ve al entrar. No se añade una pestaña nueva ni una ruta nueva.

### 2.3 Borrar un préstamo con abonos se bloquea

Si el préstamo tiene abonos activos, el botón de borrar muestra: "Este préstamo tiene N abonos. Borra primero los abonos." Primero se borran los abonos (con Deshacer) y después el préstamo.

Motivo: un abono sin préstamo dejaría dinero entrando a una cuenta sin una deuda que lo explique. La alternativa de borrar en cascada complica el Deshacer y oculta movimientos sin que el usuario lo pida.

### 2.4 Prestado es una categoría del sistema, no archivable

Se siembra con ID fijo y aparece como categoría de gasto normal (se puede renombrar, usar en presupuestos y ver en el historial). No se puede archivar desde Categorías: es la categoría que usan los préstamos. Si se renombra, la siembra por ID fijo evita que se recree.

### 2.5 "Dar por perdida": cerrar sin borrar ni mover saldos

Un préstamo activo con pendiente puede marcarse como **perdido**:

- Se guarda `writtenOffAt` en el propio préstamo. No se crea un movimiento.
- La deuda sale del total pendiente y pasa al bloque "Perdidas".
- El gasto del préstamo y sus abonos se conservan tal cual: el presupuesto y el Resumen no cambian.
- La cuenta no se mueve: no entra ni sale dinero.
- Se puede deshacer desde el toast y volver a activar desde el detalle.
- Mientras está perdida no admite abonos ni ediciones del préstamo ni de sus abonos; primero se reactiva.

Motivo: "perdonar" la deuda no es un movimiento de dinero. Un movimiento falso ensuciaría Movimientos, cuentas y presupuesto. El campo de estado mantiene el historial y permite revertir.

### 2.6 Deudas anteriores a F3 no se registran

El módulo empieza vacío. No hay importación ni migración de deudas que ya existían antes de F3: Ángel las recuerda personalmente. Si alguna de esas deudas viejas se paga, se registra como un **ingreso normal**, sin vincularlo a un préstamo. Solo los préstamos creados desde F3 en adelante aparecen en "Me deben" y afectan el gasto del período.

## 3. Corrección previa de F2 (necesaria)

`seedDefaultCategories` y `seedDefaultAccounts` buscan el registro existente por nombre. Si un registro por defecto se renombró, no lo encuentran e intentan añadir otro con el mismo ID fijo; la transacción falla, `main.tsx` captura el error y la siembra se aborta. Con F3 eso impediría crear la categoría Prestado en una base donde se renombró Comida, Efectivo, etc.

Corrección:

- Buscar primero por `id` fijo (`database.categories.get(item.id)`, `database.accounts.get(item.id)`) y no añadir si ya existe.
- Añadir pruebas: renombrar una categoría y una cuenta por defecto, ejecutar la siembra otra vez y comprobar que no lanza, no duplica y conserva el nombre editado.

Va en un commit aparte antes de F3-A, con `test`, `lint` y `build` verdes.

## 4. Modelo de datos

### 4.1 Tipos (`src/db/types.ts`)

```ts
export type TransactionType = 'income' | 'expense' | 'transfer' | 'debtPayment'
export type EntryType = Exclude<TransactionType, 'debtPayment'>

export type Transaction = SyncFields & {
  type: TransactionType
  amountCents: number
  categoryId?: string
  accountId?: string
  transferAccountId?: string
  debtorName?: string   // solo préstamo: type 'expense' + categoría Prestado
  debtId?: string       // solo abono: id del préstamo
  writtenOffAt?: string // solo préstamo: fecha en que se dio por perdido
  note?: string
  date: string
}
```

- `EntryType` se usa en el registro rápido y en el editor genérico para que los chips sigan siendo Gasto / Ingreso / Transferencia.
- `debtorName` distingue un préstamo de un gasto normal en Prestado.
- `debtId` vincula cada abono con su préstamo.
- `writtenOffAt` marca la deuda como perdida sin borrar el préstamo ni sus abonos.

### 4.2 Semilla

- `PRESTADO_CATEGORY_ID = 'd0c00000-0000-4000-8000-000000000007'` en `src/lib/debts.ts`.
- `DEFAULT_CATEGORY_SEEDS` añade `{ id: PRESTADO_CATEGORY_ID, name: 'Prestado', kind: 'expense', sortOrder: 6 }`.
- Las pruebas de semilla dejan de depender de índices (`DEFAULT_CATEGORY_SEEDS[6]`) y buscan por nombre.

### 4.3 Dexie v5 (`src/db/database.ts`)

Mismos stores que v4, con un índice nuevo para buscar abonos por préstamo:

```ts
transactions: 'id, type, categoryId, accountId, transferAccountId, debtId, date, updatedAt, deletedAt, synced'
```

`version(5).upgrade((tx) => migrateFixedSeedIds(tx))` reutiliza la migración de F2 para renombrar una categoría Prestado antigua (si existiera) al ID fijo. No hay tabla nueva ni pérdida de datos.

### 4.4 Migración

- Una base v4 sin Prestado recibe la categoría al abrir, por la siembra por ID fijo.
- Una base v4 con una categoría "Prestado" de ID aleatorio la renombra al ID fijo en la migración v5.
- Una base v3 pasa por v4 y v5; la prueba existente se amplía para incluir Prestado y comprobar que no se pierde nada.
- No se reescriben referencias de deudas porque no existían antes de v5.

## 5. Lógica pura (`src/lib/debts.ts` + pruebas)

```ts
export const PRESTADO_CATEGORY_ID = 'd0c00000-0000-4000-8000-000000000007'

export function isLoan(transaction: Transaction): boolean
export function isDebtPayment(transaction: Transaction): boolean
export function isLost(transaction: Transaction): boolean
export function activePaymentsForLoan(transactions: readonly Transaction[], loanId: string): Transaction[]
export function paidCentsForLoan(transactions: readonly Transaction[], loanId: string): number
export function pendingCentsForLoan(transactions: readonly Transaction[], loan: Transaction): number
export function maxPaymentCents(transactions: readonly Transaction[], loanId: string, excludePaymentId?: string): number
export function earliestPaymentDate(transactions: readonly Transaction[], loanId: string): string | undefined
export function debtAdjustmentForPeriodCents(transactions: readonly Transaction[], periodKey: string, startDay = 1): number

export type DebtStatus = 'active' | 'paid' | 'lost'

export type DebtSummary = {
  loan: Transaction
  debtorName: string
  principalCents: number
  paidCents: number
  pendingCents: number
  payments: Transaction[]
  status: DebtStatus
}

export function debtSummaries(transactions: readonly Transaction[]): DebtSummary[]
export function totalPendingCents(transactions: readonly Transaction[]): number
```

Reglas:

- Solo cuentan movimientos activos (`deletedAt === undefined`).
- `paidCentsForLoan` suma abonos activos de ese préstamo, sin importar el mes.
- `pendingCents = max(0, principal - paid)`.
- `isLost` es `isLoan && writtenOffAt !== undefined`.
- `status`: `lost` si tiene `writtenOffAt`; si no, `paid` si el pendiente es 0; si no, `active`.
- `debtSummaries` incluye todos los préstamos no borrados (activos, pagados y perdidos), ordenados por fecha del préstamo, del más antiguo al más nuevo.
- `totalPendingCents` suma solo los préstamos con estado `active`: ni pagados ni perdidos.
- `maxPaymentCents` descuenta el abono que se está editando para no contar dos veces y devuelve 0 si el préstamo está perdido. Así la lógica también impide abonar a una deuda cerrada.
- `earliestPaymentDate` sirve para impedir mover el préstamo a una fecha posterior a un abono.
- `debtAdjustmentForPeriodCents` devuelve cuánto se descontó del gasto del período por abonos a préstamos de ese período. Alimenta los avisos de Resumen y Presupuesto.

## 6. Presupuesto y resumen

### 6.1 Gasto efectivo del período (`src/lib/budget.ts`)

```ts
export function effectiveExpenseTransactions(
  transactions: readonly Transaction[],
  periodKey: string,
  startDay = 1,
): Transaction[]
```

- Toma los movimientos activos del período.
- Excluye los abonos (`debtPayment`): no son ingreso ni gasto del mes en que se cobran.
- Para cada préstamo del período, descuenta todos sus abonos activos (aunque sean de otro mes) y devuelve una copia con el monto neto.
- Si el préstamo queda en cero, no lo incluye.
- Un préstamo dado por perdido sigue igual: conserva su gasto neto. `writtenOffAt` no toca el presupuesto.
- El resto de movimientos queda igual.

Uso:

- `financeOverview`: usa esta lista para `expenseCents`, para `debtAdjustmentCents` y para las alertas de presupuesto.
- `BudgetSection`: usa esta lista para el gasto total, el estado del presupuesto total y los límites por categoría.
- `incomeCents`, `availableCents` y `recentTransactions` siguen usando los movimientos reales.
- `availableCents` sigue siendo el saldo real de las cuentas: el préstamo lo baja y el abono lo sube.
- `accountBalanceCents` trata un abono (`debtPayment`) como entrada a la cuenta que recibe. Sin este cambio, el saldo no subiría aunque el abono exista.
- `FinanceOverview` añade `debtAdjustmentCents`: gasto bruto del período menos gasto efectivo. Es 0 si no hay abonos que afecten al período.

Así, un préstamo de $100 en noviembre y un abono de $40 en diciembre dejan:

- Noviembre: gasto Prestado $60.
- Diciembre: gasto $0 por el abono; ingreso $0.
- Cuenta: −$100 en noviembre y +$40 en diciembre.
- Me deben: $60.

### 6.2 Consistencia de cifras (subtotal diario, Resumen y presupuesto)

Las tres vistas miden cosas distintas y deben poder explicarse entre sí:

| Vista | Préstamo $100 (10 nov) | Abono $40 (5 dic) | Regla |
|---|---|---|---|
| Movimientos, 10 nov | Fila −$100; subtotal del día −$100 | — | El subtotal del día es la suma aritmética de las filas visibles. |
| Movimientos, 5 dic | — | Fila +$40 (tipo "Abono", color neutro); subtotal +$40 | El abono es entrada de dinero, no ingreso. |
| Resumen, noviembre | Gastos $60 | — | Gasto efectivo: préstamo menos todos sus abonos. |
| Resumen, diciembre | — | Gastos $0; Ingresos $0 | El abono no es ingreso ni gasto de diciembre. |
| Presupuesto, noviembre | Prestado $60; total $60 | — | Usa el mismo gasto efectivo que el Resumen. |
| Cuenta | −$100 | +$40 | Saldo real, sin neteos de reporte. |

Reglas para que no se contradigan:

- `transactionNetCents` de un abono devuelve `+amountCents`. El subtotal del día siempre suma las filas que se ven. Nada de fila `+$40` con subtotal `0`.
- El Resumen y el Presupuesto usan **la misma** `effectiveExpenseTransactions`; por construcción no pueden dar cifras distintas.
- Si el gasto efectivo del período es menor que el gasto bruto por abonos a préstamos de ese período (sean del mismo mes o de otro), el Resumen muestra bajo las cifras: "Gastos netos: se descontaron $X de abonos a préstamos." El Presupuesto muestra el mismo aviso junto al total. Ambos usan `debtAdjustmentForPeriodCents`.
- En el período del abono no se descuenta nada: el abono ya redujo el gasto del período del préstamo.
- "Ingresos" nunca incluye abonos. La fila de abono se distingue por tipo "Abono" y color neutro, no por el verde de ingreso.
- `availableCents` y el saldo de cada cuenta son flujo real: no se netean.

### 6.3 Movimientos

- El filtro de tipo añade **Abonos**.
- El filtro de categoría Prestado muestra los préstamos; los abonos se encuentran por tipo Abonos o por búsqueda del nombre.
- La búsqueda incluye "Abono de Juan" y "Préstamo a Juan".
- Un préstamo dado por perdido sigue apareciendo como gasto normal en Movimientos; el estado "Perdida" solo se ve en "Me deben".

## 7. Interfaz

### 7.1 Sección Me deben (`src/features/finance/DebtSection.tsx`)

- Cabecera: título "Me deben", total pendiente destacado y botón "Registrar préstamo".
- Si no hay deudas activas: texto compacto "Nadie te debe nada."; si hay pagadas o perdidas, sus bloques colapsables siguen visibles.
- Deudas activas: fila por préstamo con nombre, pendiente, "Pagado $X de $Y", fecha "Desde …" y nota. Toda la fila abre el detalle.
- Deudas pagadas: bloque colapsable "Pagadas (N)" con las mismas filas, pendiente $0 y estado "Pagada".
- Deudas perdidas: bloque colapsable "Perdidas (N)" con estado "Perdida" y el monto que quedó sin cobrar. No suma al total pendiente.
- El total pendiente no se esconde dentro de los bloques de pagadas ni perdidas.
- Sin cuentas activas: botón deshabilitado y aviso "Crea una cuenta para registrar préstamos."

Se monta en la pestaña Resumen mediante un slot opcional `afterStats` de `SummarySection`; Inicio no lo recibe y no cambia.

### 7.2 Detalle de la deuda (`DebtDetailSheet`)

- Cabecera "Préstamo a Juan".
- Tres cifras: Prestado, Pagado, Pendiente.
- Fecha, cuenta de origen y nota.
- Lista de abonos: fecha, cuenta, monto y nota; cada fila abre el editor del abono. Si la deuda está perdida, las filas de abonos no abren el editor.
- Estado visible: "Activa", "Pagada" o "Perdida".
- Acciones según estado:
  - Activa: "Abonar", "Editar préstamo", "Dar por perdida" y "Borrar préstamo".
  - Pagada: "Editar préstamo" y "Borrar préstamo"; "Abonar" y "Dar por perdida" deshabilitados.
  - Perdida: "Reactivar" y "Borrar préstamo" (con el mismo bloqueo si tiene abonos); "Abonar" y "Editar préstamo" deshabilitados.
- "Dar por perdida" pide confirmación breve, guarda `writtenOffAt` y muestra el toast "Préstamo dado por perdido." con Deshacer. No crea movimientos ni mueve saldos.
- "Reactivar" limpia `writtenOffAt` y muestra el toast "Préstamo reactivado." con Deshacer.
- El Deshacer usa el toast existente con acciones nuevas `unwriteOff` (limpiar `writtenOffAt`) y `writeOff` (volver a ponerlo), siguiendo la misma convención que `delete`/`restore`.
- Al abrir un abono o editar el préstamo se cierra el detalle y se abre el sheet correspondiente; no se apilan sheets.
- Borrar con abonos activos muestra el error explicativo y no borra. Borrar un préstamo perdido sin abonos sigue permitido, con Deshacer.

### 7.3 Registrar/editar préstamo (`LoanSheet`)

Campos: quién me debe, monto, cuenta, fecha y nota.

- Copia: "También sirve si pagaste algo que no te correspondía."
- Se guarda como gasto en Prestado y se descuenta de la cuenta.
- Editar no permite cambiar el tipo ni la categoría.
- Un préstamo perdido no se puede editar hasta reactivarlo; el sheet lo explica y ofrece "Reactivar".
- Validaciones:
  - Nombre obligatorio.
  - Monto mayor que cero.
  - Cuenta obligatoria.
  - No reducir el monto por debajo de lo ya abonado.
  - No mover la fecha a después del primer abono.
- Borrar: si no hay abonos activos, confirma y hace borrado lógico con toast y Deshacer; si hay, bloquea.

### 7.4 Abonar/editar abono (`PaymentSheet`)

Campos: monto, cuenta que recibe, fecha y nota.

- Título "Abonar a Juan" o "Editar abono".
- Muestra el máximo disponible: pendiente actual (o pendiente + abono actual al editar).
- Aviso fijo: "El abono reduce el gasto del período del préstamo. No cuenta como ingreso."
- Se guarda como `debtPayment`; suma a la cuenta y no cuenta como ingreso.
- No se puede abrir para un préstamo perdido: `maxPaymentCents` devuelve 0 y el detalle no ofrece "Abonar".
- Validaciones:
  - Monto mayor que cero.
  - No superar el máximo.
  - Fecha no anterior a la del préstamo.
- Borrar: confirma, borrado lógico y toast con Deshacer.

### 7.5 Movimientos y Resumen

- `MovementsSection` elige el sheet según el movimiento: préstamo → `LoanSheet`, abono → `PaymentSheet`, resto → editor genérico.
- Etiquetas:
  - Préstamo: tipo "Gasto", descripción "Préstamo a Juan", monto negativo.
  - Abono: tipo "Abono", descripción "Abono de Juan", monto `+` en color neutro (no verde de ingreso).
  - Para el abono, el nombre se resuelve con el préstamo de `debtId` (la lista de movimientos ya incluye todos los préstamos). Si no se encuentra, la etiqueta es "Abono".
- `SummarySection` (Inicio y Finanzas) muestra las mismas etiquetas y montos en "Últimos movimientos".
- El resumen "Gastos" y el presupuesto usan el gasto efectivo; "Ingresos" no incluye abonos.
- Si `debtAdjustmentCents > 0`, el Resumen muestra "Gastos netos: se descontaron $X de abonos a préstamos." debajo de las tres cifras; el Presupuesto muestra el mismo aviso junto al total. Sin abonos que afecten al período, no aparece.
- El subtotal diario de Movimientos suma las filas visibles: un abono suma, un préstamo resta.

### 7.6 Estilos (`src/styles/index.css`)

- Sección, filas y detalle con los tokens existentes; sin colores nuevos.
- Filas y botones con mínimo 44px; nombres y notas largas con `overflow-wrap: anywhere`.
- Estados "Pagada" y "Perdida" con texto, no solo color.
- El abono usa color neutro; no hereda el verde de ingreso ni el rojo de gasto.
- Sin animaciones nuevas; las transiciones existentes de presión y sheets aplican.
- Verificar a 390px que no hay scroll horizontal y que la sección no tapa los últimos movimientos.

## 8. Casos límite y reglas

- Un abono nunca puede superar el pendiente; el máximo se calcula con todos los abonos activos.
- Editar el monto del préstamo por debajo de lo abonado se rechaza.
- Editar la fecha del préstamo después del primer abono se rechaza.
- Editar la fecha de un abono a antes del préstamo se rechaza.
- Borrar un préstamo con abonos activos se bloquea; primero se borran los abonos.
- Borrar un abono recalcula pendiente, gasto del período del préstamo y saldo de la cuenta.
- Un préstamo totalmente pagado pasa a "Pagadas", pero sigue en Movimientos y en el historial.
- Un abono en otro mes reduce el gasto del período del préstamo, no el del mes del abono.
- "Dar por perdida" solo está disponible si el pendiente es mayor que cero.
- Dar por perdida no crea un movimiento ni cambia el saldo de ninguna cuenta; conserva el gasto y los abonos.
- Una deuda perdida no admite abonos ni ediciones del préstamo ni de sus abonos hasta reactivarse.
- Reactivar devuelve la deuda a "Activas" o "Pagadas" según su pendiente y la vuelve a sumar al total pendiente si corresponde.
- Borrar una deuda perdida sigue la misma regla: si tiene abonos activos, se bloquea.
- El total pendiente excluye deudas pagadas y perdidas.
- Las deudas anteriores a F3 no se importan; si se cobran, se registran como ingreso normal sin vincular.
- El subtotal del día en Movimientos es la suma de las filas visibles; no se recalcula con el gasto efectivo.
- El gasto del Resumen y el del Presupuesto salen de la misma lista efectiva; si hay abonos que reduzcan el gasto del período, ambos muestran el mismo aviso.
- Una cuenta archivada se conserva como opción al editar un préstamo o abono existente; para uno nuevo solo se ofrecen cuentas activas.
- Prestado no se puede archivar; si se renombra, el ID fijo sigue siendo el mismo.
- Los abonos no cuentan como ingreso en Inicio, Resumen, presupuesto ni análisis futuro.
- El total pendiente no incluye préstamos borrados ni abonos borrados.

## 9. Pruebas

### 9.1 Unitarias

`src/lib/debts.test.ts`:

- `isLoan` / `isDebtPayment` / `isLost`.
- Pendiente y pagado con abonos parciales, totales y borrados.
- Varios préstamos y abonos cruzados.
- `maxPaymentCents` para alta y edición; devuelve 0 en una deuda perdida.
- `earliestPaymentDate`.
- `debtSummaries` con estados `active`, `paid` y `lost`, y `totalPendingCents` que excluye pagadas y perdidas.
- Dar por perdida conserva pagado, pendiente y gasto; reactivar vuelve a sumar al total.
- `debtAdjustmentForPeriodCents`: 0 sin abonos, $40 con un abono que afecta al período, 0 en el período del abono.

`src/lib/budget.test.ts`:

- Préstamo de $100 y abono de $40 en otro mes: gasto del préstamo $60, gasto del mes del abono $0, ingreso $0.
- Préstamo totalmente pagado: gasto 0 y pendiente 0.
- Abono borrado: vuelve el gasto y el pendiente.
- `accountBalanceCents` suma el abono a la cuenta que recibe y no toca las demás.
- `financeOverview`: disponible y saldo real reflejan −$100 y +$40; `expenseCents` refleja el neto; `debtAdjustmentCents` refleja $40.
- `financeOverview` y `BudgetSection` dan el mismo gasto y el mismo neto de Prestado para el mismo período.
- Deuda perdida: el gasto efectivo y el presupuesto no cambian; solo baja el total pendiente.
- `categoryBudgetSummaries` con Prestado ajustado.
- Movimientos normales siguen dando los mismos resultados que antes.

`src/db/database.test.ts`:

- Semilla con 9 categorías y Prestado con ID fijo.
- Renombrar una categoría y una cuenta por defecto y volver a sembrar: sin error ni duplicados (corrección F2).
- Migración v4→v5 con Prestado de ID aleatorio: queda el ID fijo.
- Migración v3→v5 existente ampliada con Prestado y sin pérdida de datos.
- Lectura/escritura de un abono con `debtId`.

`src/lib/transactions.test.ts`:

- Filtro por tipo `debtPayment`.
- `transactionNetCents`: abono `+`, préstamo `−`, transferencia 0.
- Subtotal del día con abono: +$40 (suma de las filas); con préstamo: −$100; con ambos: −$60.

### 9.2 Navegador (Edge headless, build de producción)

- 390×844 y escritorio: sin desbordes, filas y botones ≥44px.
- Crear préstamo; comprobar sección, Movimientos, saldo, presupuesto y resumen.
- Abonar parcial en otro mes; comprobar neto del período del préstamo, ingreso 0 y saldo.
- Comprobar la tabla de consistencia: subtotal del día del préstamo −$100, subtotal del día del abono +$40, Resumen del préstamo $60, Presupuesto del préstamo $60 y aviso de abonos.
- Dar por perdida; comprobar que el total pendiente baja, que el gasto y el saldo no cambian y que el Deshacer la reactiva.
- Intentar abonar o editar una deuda perdida; comprobar que está bloqueado.
- Intentar abonar de más; comprobar error.
- Editar préstamo por debajo de lo pagado; comprobar error.
- Borrar abono; comprobar recálculo y Deshacer.
- Borrar préstamo con abonos; comprobar bloqueo; borrar abonos y luego el préstamo.
- Deuda pagada pasa a "Pagadas".
- Nombre y nota largos sin overflow.
- Sin cuentas activas: acciones deshabilitadas.

### 9.3 Manual en iPhone

- Registrar un préstamo desde Finanzas → Resumen → "Registrar préstamo".
- Ver que el saldo de la cuenta baja y el gasto Prestado sube.
- Abonar desde el detalle, con otra cuenta y otra fecha; ver el saldo subir y el pendiente bajar.
- Comprobar que el abono no suma a Ingresos y que el gasto del período del préstamo baja.
- Dar por perdida una deuda y comprobar que baja el total pendiente, que el gasto sigue igual y que el Deshacer la reactiva.
- Editar/borrar y usar Deshacer.
- Repetir sin conexión y tras cerrar/abrir la app.
- Confirmar que una deuda anterior a F3 no aparece; si se cobra, registrarla como ingreso normal.

## 10. Pasos de implementación

### Paso 0 — Corrección de F2

- Cambiar la siembra a búsqueda por ID fijo.
- Pruebas de renombrado.
- `test`, `lint`, `build` y commit.

### F3-A — Datos y lógica (sin interfaz)

- Tipos `TransactionType`/`EntryType`, campos `debtorName`, `debtId` y `writtenOffAt`.
- Prestado en semillas con ID fijo.
- Dexie v5 con índice `debtId` y migración.
- `src/lib/debts.ts` + pruebas, incluido "dar por perdida" y `debtAdjustmentForPeriodCents`.
- `accountBalanceCents` con abonos + prueba.
- `effectiveExpenseTransactions` + integración en `financeOverview`/`BudgetSection` + pruebas de consistencia.
- Actualizar mapas de tipos y filtros para que compile.
- `test`, `lint`, `build` y commit.

### F3-B — Interfaz

- `DebtSection`, `DebtDetailSheet`, `LoanSheet`, `PaymentSheet`, con "Dar por perdida" y "Reactivar".
- Slot `afterStats` en `SummarySection`; integración en `FinancePage`.
- Etiquetas/montos en `SummarySection` y `MovementsSection`; filtro Abonos; subtotal diario que suma filas.
- Avisos de gasto neto en Resumen y Presupuesto cuando `debtAdjustmentCents > 0`.
- Prestado no archivable en Categorías.
- CSS y verificación 390/escritorio, incluida la tabla de consistencia.
- `test`, `lint`, `build` y commit.

### F3-C — Cierre

- `SPEC.md`: modelo, semántica de presupuesto, sección, "dar por perdida", deudas anteriores y migración v5.
- `DECISIONS.md`: modelo de transacciones, neteo de abonos, subtotal de Movimientos, borrado bloqueado, "dar por perdida", Prestado no archivable y deudas anteriores.
- `TASKS.md`: marcar F3.
- `HANDOFF.md`: estado, pruebas y siguiente F4 (plan primero).
- `test`, `lint`, `build` finales y commit.

## 11. Archivos previstos

- `src/db/types.ts`
- `src/db/seed.ts`
- `src/db/database.ts`
- `src/db/migrations.ts` (solo si hace falta ajustar la migración)
- `src/db/database.test.ts`
- `src/lib/debts.ts` (nuevo)
- `src/lib/debts.test.ts` (nuevo)
- `src/lib/budget.ts`
- `src/lib/budget.test.ts`
- `src/lib/transactions.ts`
- `src/lib/transactions.test.ts`
- `src/features/finance/DebtSection.tsx` (nuevo)
- `src/features/finance/DebtSheets.tsx` (nuevo)
- `src/features/finance/SummarySection.tsx`
- `src/features/finance/FinancePage.tsx`
- `src/features/finance/MovementsSection.tsx`
- `src/features/finance/BudgetSection.tsx` (gasto efectivo y aviso de abonos)
- `src/features/finance/QuickEntrySheet.tsx` (solo el tipo `EntryType`)
- `src/features/finance/CategoriesPage.tsx` (bloqueo de archivar Prestado)
- `src/App.tsx` (tipo `EntryType` del registro rápido y acciones del toast para deshacer "dar por perdida")
- `src/styles/index.css`
- `docs/SPEC.md`, `docs/DECISIONS.md`, `docs/TASKS.md`, `docs/HANDOFF.md`

## 12. Fuera de alcance

- Intereses, plazos, recordatorios o notificaciones.
- Varias monedas.
- Editar un abono para moverlo a otro préstamo.
- Borrado en cascada de préstamo + abonos.
- Cambios en Tareas/Pomodoro, sincronización o fase 3.
- Análisis y CSV (F5).
- Recurrentes (F4).
- Añadir "Me deben" a Inicio; el requisito lo pide en Finanzas.
- Importar o migrar deudas anteriores a F3. Si se cobran, se registran como ingreso normal.

## 13. Aprobación

**Aprobada** la revisión 2 completa:

1. Modelo de una sola tabla: préstamo = gasto con `debtorName`; abono = `debtPayment` con `debtId`.
2. Sección en Resumen, sin quinta pestaña.
3. Borrado de préstamo con abonos bloqueado hasta borrar los abonos.
4. Prestado como categoría del sistema no archivable (sí renombrable).
5. Corrección previa de la siembra de F2.
6. "Dar por perdida" con `writtenOffAt`: cierra la deuda, la saca del total pendiente, conserva gasto y abonos, no mueve saldos y se deshace.
7. Las deudas anteriores a F3 no se importan; si se cobran, se registran como ingreso normal.
8. Consistencia: el subtotal diario de Movimientos suma las filas (abono +), y el gasto del Resumen y del Presupuesto salen de la misma lista efectiva, con aviso cuando hay abonos de otro período.

**Implementación cerrada el 15-dic-2026.** Las decisiones quedaron reflejadas en `docs/SPEC.md`, `docs/DECISIONS.md`, `docs/TASKS.md` y `docs/HANDOFF.md`.
