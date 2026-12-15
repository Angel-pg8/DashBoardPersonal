import 'fake-indexeddb/auto'
import Dexie, { type Table } from 'dexie'
import { afterEach, describe, expect, it } from 'vitest'
import { PersonalDashboardDatabase, withSyncFields } from './database'
import { DEFAULT_ACCOUNT_SEEDS, DEFAULT_CATEGORY_SEEDS, seedDefaultAccounts, seedDefaultCategories } from './seed'
import type { Account, Budget, Category, PomodoroSession, Task, Transaction } from './types'
import { PRESTADO_CATEGORY_ID } from '../lib/debts'

const databases: PersonalDashboardDatabase[] = []
function createDatabase() {
  const database = new PersonalDashboardDatabase(`test-${crypto.randomUUID()}`)
  databases.push(database)
  return database
}

afterEach(async () => {
  await Promise.all(databases.splice(0).map((database) => database.delete()))
})

describe('local database', () => {
  it('seeds default categories once, including income and expense', async () => {
    const database = createDatabase()
    await seedDefaultCategories(database)
    await seedDefaultCategories(database)

    const categories = await database.categories.toArray()
    expect(categories).toHaveLength(DEFAULT_CATEGORY_SEEDS.length)
    expect(categories.map((category) => category.id).sort()).toEqual(DEFAULT_CATEGORY_SEEDS.map((category) => category.id).sort())
    expect(categories.some((category) => category.kind === 'income')).toBe(true)
    expect(categories.some((category) => category.kind === 'expense')).toBe(true)
    expect(categories.find((category) => category.id === PRESTADO_CATEGORY_ID)).toMatchObject({ name: 'Prestado', kind: 'expense', sortOrder: 6 })
    expect(categories.every((category) => category.synced === false)).toBe(true)
  })

  it('seeds fixed IDs for the default accounts', async () => {
    const database = createDatabase()
    await seedDefaultAccounts(database)
    await seedDefaultAccounts(database)

    const accounts = await database.accounts.orderBy('name').toArray()
    expect(accounts.map((account) => account.name)).toEqual(['Ahorro', 'Banco', 'Efectivo'])
    expect(accounts.map((account) => account.id).sort()).toEqual(DEFAULT_ACCOUNT_SEEDS.map((account) => account.id).sort())
    expect(accounts.every((account) => account.openingBalanceCents === 0 && account.archived === false)).toBe(true)
  })

  it('keeps renamed default records when seeding again', async () => {
    const database = createDatabase()
    await seedDefaultCategories(database)
    await seedDefaultAccounts(database)

    const food = DEFAULT_CATEGORY_SEEDS[0]
    const cash = DEFAULT_ACCOUNT_SEEDS[0]
    await database.categories.update(food.id, { name: 'Comida casera', updatedAt: '2026-12-14T00:00:00.000Z', synced: false })
    await database.accounts.update(cash.id, { name: 'Billetera', updatedAt: '2026-12-14T00:00:00.000Z', synced: false })

    await expect(seedDefaultCategories(database)).resolves.toBeUndefined()
    await expect(seedDefaultAccounts(database)).resolves.toBeUndefined()

    expect(await database.categories.count()).toBe(DEFAULT_CATEGORY_SEEDS.length)
    expect(await database.accounts.count()).toBe(DEFAULT_ACCOUNT_SEEDS.length)
    expect((await database.categories.get(food.id))?.name).toBe('Comida casera')
    expect((await database.accounts.get(cash.id))?.name).toBe('Billetera')
  })

  it('creates and reads a transaction with sync fields', async () => {
    const database = createDatabase()
    const record = withSyncFields({
      type: 'expense' as const,
      amountCents: 1250,
      categoryId: 'food',
      date: '2026-10-31',
    })
    await database.transactions.add(record)

    const stored = await database.transactions.get(record.id)
    expect(stored).toMatchObject({ ...record, synced: false })
    expect(stored?.id).toMatch(/^[0-9a-f-]{36}$/i)
    expect(stored?.createdAt).toBe(stored?.updatedAt)
  })

  it('migrates v1 data to v2 without removing existing movements', async () => {
    const name = `legacy-${crypto.randomUUID()}`
    class V1Database extends Dexie {
      transactions!: Table<Transaction, string>

      constructor() {
        super(name)
        this.version(1).stores({
          transactions: 'id, type, categoryId, date, updatedAt, deletedAt, synced',
          categories: 'id, kind, name, [kind+name], sortOrder, updatedAt, deletedAt, synced',
          budgets: 'id, month, categoryId, updatedAt, deletedAt, synced',
        })
      }
    }

    const legacy = new V1Database()
    const record = withSyncFields({ type: 'expense' as const, amountCents: 499, categoryId: 'food', date: '2026-11-01' })
    await legacy.transactions.add(record)
    legacy.close()

    const migrated = new PersonalDashboardDatabase(name)
    databases.push(migrated)
    expect(await migrated.transactions.get(record.id)).toMatchObject(record)
    expect(migrated.accounts).toBeDefined()
  })

  it('migrates v2 data to v3 without removing existing accounts or transactions, and enables tasks and pomodoroSessions', async () => {
    const name = `legacy-v2-${crypto.randomUUID()}`
    class V2Database extends Dexie {
      accounts!: Table<Account, string>
      transactions!: Table<Transaction, string>

      constructor() {
        super(name)
        this.version(1).stores({
          transactions: 'id, type, categoryId, date, updatedAt, deletedAt, synced',
          categories: 'id, kind, name, [kind+name], sortOrder, updatedAt, deletedAt, synced',
          budgets: 'id, month, categoryId, updatedAt, deletedAt, synced',
        })
        this.version(2).stores({
          accounts: 'id, name, kind, archived, updatedAt, deletedAt, synced',
          transactions: 'id, type, categoryId, accountId, transferAccountId, date, updatedAt, deletedAt, synced',
          categories: 'id, kind, name, [kind+name], sortOrder, updatedAt, deletedAt, synced',
          budgets: 'id, month, categoryId, updatedAt, deletedAt, synced',
        })
      }
    }

    const legacy = new V2Database()
    const accountRecord = withSyncFields({
      name: 'Banco Principal',
      kind: 'bank' as const,
      openingBalanceCents: 50000,
      archived: false,
    })
    const txRecord = withSyncFields({
      type: 'expense' as const,
      amountCents: 2500,
      accountId: accountRecord.id,
      categoryId: 'services',
      date: '2026-11-23',
    })

    await legacy.accounts.add(accountRecord)
    await legacy.transactions.add(txRecord)
    legacy.close()

    // Open database with v3 (PersonalDashboardDatabase)
    const migrated = new PersonalDashboardDatabase(name)
    databases.push(migrated)

    // Existing accounts and transactions must remain intact
    const fetchedAccount = await migrated.accounts.get(accountRecord.id)
    expect(fetchedAccount).toMatchObject(accountRecord)

    const fetchedTx = await migrated.transactions.get(txRecord.id)
    expect(fetchedTx).toMatchObject(txRecord)

    // New tables tasks and pomodoroSessions must be operational
    expect(migrated.tasks).toBeDefined()
    expect(migrated.pomodoroSessions).toBeDefined()

    const taskRecord: Task = withSyncFields({
      title: 'Diseñar interfaz',
      status: 'pending' as const,
      isCurrent: true,
      priority: 'high' as const,
      sortOrder: 1,
    })
    await migrated.tasks.add(taskRecord)
    const fetchedTask = await migrated.tasks.get(taskRecord.id)
    expect(fetchedTask).toMatchObject(taskRecord)

    const sessionRecord: PomodoroSession = withSyncFields({
      taskId: taskRecord.id,
      type: 'focus' as const,
      durationSeconds: 1500,
      targetDurationSeconds: 1500,
      startedAt: '2026-11-23T12:00:00.000Z',
      endedAt: '2026-11-23T12:25:00.000Z',
      completed: true,
    })
    await migrated.pomodoroSessions.add(sessionRecord)
    const fetchedSession = await migrated.pomodoroSessions.get(sessionRecord.id)
    expect(fetchedSession).toMatchObject(sessionRecord)
  })

  it('migrates v3 default seeds and every reference to their fixed IDs without losing data', async () => {
    const name = `legacy-v3-${crypto.randomUUID()}`
    class V3Database extends Dexie {
      accounts!: Table<Account, string>
      transactions!: Table<Transaction, string>
      categories!: Table<Category, string>
      budgets!: Table<Budget, string>

      constructor() {
        super(name)
        this.version(1).stores({
          transactions: 'id, type, categoryId, date, updatedAt, deletedAt, synced',
          categories: 'id, kind, name, [kind+name], sortOrder, updatedAt, deletedAt, synced',
          budgets: 'id, month, categoryId, updatedAt, deletedAt, synced',
        })
        this.version(2).stores({
          accounts: 'id, name, kind, archived, updatedAt, deletedAt, synced',
          transactions: 'id, type, categoryId, accountId, transferAccountId, date, updatedAt, deletedAt, synced',
          categories: 'id, kind, name, [kind+name], sortOrder, updatedAt, deletedAt, synced',
          budgets: 'id, month, categoryId, updatedAt, deletedAt, synced',
        })
        this.version(3).stores({
          accounts: 'id, name, kind, archived, updatedAt, deletedAt, synced',
          transactions: 'id, type, categoryId, accountId, transferAccountId, date, updatedAt, deletedAt, synced',
          categories: 'id, kind, name, [kind+name], sortOrder, updatedAt, deletedAt, synced',
          budgets: 'id, month, categoryId, updatedAt, deletedAt, synced',
          tasks: 'id, status, isCurrent, priority, dueDate, sortOrder, updatedAt, deletedAt, synced',
          pomodoroSessions: 'id, taskId, type, completed, startedAt, endedAt, updatedAt, deletedAt, synced',
        })
      }
    }

    const now = '2026-12-01T00:00:00.000Z'
    const legacy = new V3Database()
    const foodId = crypto.randomUUID()
    const salaryId = crypto.randomUUID()
    const customCategoryId = crypto.randomUUID()
    const legacyPrestadoId = crypto.randomUUID()
    const cashId = crypto.randomUUID()
    const bankId = crypto.randomUUID()
    const customAccountId = crypto.randomUUID()

    await legacy.categories.bulkAdd([
      { id: foodId, name: 'Comida', kind: 'expense', sortOrder: 0, createdAt: now, updatedAt: now, synced: true },
      { id: salaryId, name: 'Salario', kind: 'income', sortOrder: 0, createdAt: now, updatedAt: now, synced: false },
      { id: customCategoryId, name: 'Mascotas', kind: 'expense', sortOrder: 7, createdAt: now, updatedAt: now, synced: true },
      { id: legacyPrestadoId, name: 'Prestado', kind: 'expense', sortOrder: 6, createdAt: now, updatedAt: now, synced: true },
    ])
    await legacy.accounts.bulkAdd([
      { id: cashId, name: 'Efectivo', kind: 'cash', openingBalanceCents: 1500, archived: false, createdAt: now, updatedAt: now, synced: false },
      { id: bankId, name: 'Banco', kind: 'bank', openingBalanceCents: 0, archived: false, createdAt: now, updatedAt: now, synced: false },
      { id: customAccountId, name: 'Tarjeta', kind: 'card', openingBalanceCents: 0, archived: false, createdAt: now, updatedAt: now, synced: false },
    ])

    const expense = withSyncFields({ type: 'expense' as const, amountCents: 1200, categoryId: foodId, accountId: cashId, date: '2026-12-02' })
    const income = withSyncFields({ type: 'income' as const, amountCents: 5000, categoryId: salaryId, accountId: bankId, date: '2026-12-01' })
    const transfer = withSyncFields({ type: 'transfer' as const, amountCents: 1000, accountId: cashId, transferAccountId: bankId, date: '2026-12-03' })
    const custom = withSyncFields({ type: 'expense' as const, amountCents: 300, categoryId: customCategoryId, accountId: customAccountId, date: '2026-12-04' })
    const loan = withSyncFields({ type: 'expense' as const, amountCents: 10000, categoryId: legacyPrestadoId, accountId: cashId, debtorName: 'Juan', date: '2026-12-05' })
    await legacy.transactions.bulkAdd([{ ...expense, synced: true }, income, transfer, custom, loan])

    const foodBudget = withSyncFields({ month: '2026-12', categoryId: foodId, limitCents: 5000 })
    const totalBudget = withSyncFields({ month: '2026-12', limitCents: 20000 })
    await legacy.budgets.bulkAdd([{ ...foodBudget, synced: true }, totalBudget])
    legacy.close()

    const migrated = new PersonalDashboardDatabase(name)
    databases.push(migrated)

    const fixedFoodId = DEFAULT_CATEGORY_SEEDS.find((category) => category.name === 'Comida')!.id
    const fixedSalaryId = DEFAULT_CATEGORY_SEEDS.find((category) => category.name === 'Salario')!.id
    const fixedCashId = DEFAULT_ACCOUNT_SEEDS[0].id
    const fixedBankId = DEFAULT_ACCOUNT_SEEDS[1].id

    expect(await migrated.categories.get(foodId)).toBeUndefined()
    expect(await migrated.categories.get(salaryId)).toBeUndefined()
    expect(await migrated.categories.get(legacyPrestadoId)).toBeUndefined()
    expect(await migrated.categories.get(fixedFoodId)).toMatchObject({ name: 'Comida', kind: 'expense', sortOrder: 0, synced: false })
    expect(await migrated.categories.get(fixedSalaryId)).toMatchObject({ name: 'Salario', kind: 'income', sortOrder: 0 })
    expect(await migrated.categories.get(PRESTADO_CATEGORY_ID)).toMatchObject({ name: 'Prestado', kind: 'expense' })
    expect(await migrated.categories.get(customCategoryId)).toMatchObject({ name: 'Mascotas', synced: true })

    expect(await migrated.accounts.get(cashId)).toBeUndefined()
    expect(await migrated.accounts.get(bankId)).toBeUndefined()
    expect(await migrated.accounts.get(fixedCashId)).toMatchObject({ name: 'Efectivo', openingBalanceCents: 1500 })
    expect(await migrated.accounts.get(fixedBankId)).toMatchObject({ name: 'Banco' })
    expect(await migrated.accounts.get(customAccountId)).toMatchObject({ name: 'Tarjeta' })

    expect(await migrated.transactions.get(expense.id)).toMatchObject({ categoryId: fixedFoodId, accountId: fixedCashId, synced: false })
    expect(await migrated.transactions.get(income.id)).toMatchObject({ categoryId: fixedSalaryId, accountId: fixedBankId })
    expect(await migrated.transactions.get(transfer.id)).toMatchObject({ accountId: fixedCashId, transferAccountId: fixedBankId })
    expect(await migrated.transactions.get(custom.id)).toMatchObject({ categoryId: customCategoryId, accountId: customAccountId })
    expect(await migrated.transactions.get(loan.id)).toMatchObject({ categoryId: PRESTADO_CATEGORY_ID, debtorName: 'Juan' })

    expect(await migrated.budgets.get(foodBudget.id)).toMatchObject({ categoryId: fixedFoodId, synced: false })
    expect((await migrated.budgets.get(totalBudget.id))?.categoryId).toBeUndefined()

    expect(await migrated.categories.count()).toBe(4)
    expect(await migrated.accounts.count()).toBe(3)
    expect(await migrated.transactions.count()).toBe(5)
    expect(await migrated.budgets.count()).toBe(2)
  })

  it('migrates a v4 Prestado category with a random ID to the fixed ID and keeps its references', async () => {
    const name = `legacy-v4-${crypto.randomUUID()}`
    class V4Database extends Dexie {
      accounts!: Table<Account, string>
      transactions!: Table<Transaction, string>
      categories!: Table<Category, string>
      budgets!: Table<Budget, string>

      constructor() {
        super(name)
        this.version(1).stores({
          transactions: 'id, type, categoryId, date, updatedAt, deletedAt, synced',
          categories: 'id, kind, name, [kind+name], sortOrder, updatedAt, deletedAt, synced',
          budgets: 'id, month, categoryId, updatedAt, deletedAt, synced',
        })
        this.version(2).stores({
          accounts: 'id, name, kind, archived, updatedAt, deletedAt, synced',
          transactions: 'id, type, categoryId, accountId, transferAccountId, date, updatedAt, deletedAt, synced',
          categories: 'id, kind, name, [kind+name], sortOrder, updatedAt, deletedAt, synced',
          budgets: 'id, month, categoryId, updatedAt, deletedAt, synced',
        })
        this.version(3).stores({
          accounts: 'id, name, kind, archived, updatedAt, deletedAt, synced',
          transactions: 'id, type, categoryId, accountId, transferAccountId, date, updatedAt, deletedAt, synced',
          categories: 'id, kind, name, [kind+name], sortOrder, updatedAt, deletedAt, synced',
          budgets: 'id, month, categoryId, updatedAt, deletedAt, synced',
          tasks: 'id, status, isCurrent, priority, dueDate, sortOrder, updatedAt, deletedAt, synced',
          pomodoroSessions: 'id, taskId, type, completed, startedAt, endedAt, updatedAt, deletedAt, synced',
        })
        this.version(4).stores({
          accounts: 'id, name, kind, archived, updatedAt, deletedAt, synced',
          transactions: 'id, type, categoryId, accountId, transferAccountId, date, updatedAt, deletedAt, synced',
          categories: 'id, kind, name, [kind+name], sortOrder, updatedAt, deletedAt, synced',
          budgets: 'id, month, categoryId, updatedAt, deletedAt, synced',
          tasks: 'id, status, isCurrent, priority, dueDate, sortOrder, updatedAt, deletedAt, synced',
          pomodoroSessions: 'id, taskId, type, completed, startedAt, endedAt, updatedAt, deletedAt, synced',
        })
      }
    }

    const now = '2026-12-10T00:00:00.000Z'
    const legacy = new V4Database()
    const legacyPrestadoId = crypto.randomUUID()
    const loanId = crypto.randomUUID()
    await legacy.categories.add({ id: legacyPrestadoId, name: 'Prestado', kind: 'expense', sortOrder: 6, createdAt: now, updatedAt: now, synced: true })
    await legacy.transactions.add({ id: loanId, type: 'expense', amountCents: 10000, categoryId: legacyPrestadoId, accountId: 'cash', debtorName: 'Juan', date: '2026-12-10', createdAt: now, updatedAt: now, synced: true })
    const loanBudgetId = crypto.randomUUID()
    await legacy.budgets.add({ id: loanBudgetId, month: '2026-12', categoryId: legacyPrestadoId, limitCents: 20000, createdAt: now, updatedAt: now, synced: true })
    legacy.close()

    const migrated = new PersonalDashboardDatabase(name)
    databases.push(migrated)

    expect(await migrated.categories.get(legacyPrestadoId)).toBeUndefined()
    expect(await migrated.categories.get(PRESTADO_CATEGORY_ID)).toMatchObject({ name: 'Prestado', kind: 'expense', sortOrder: 6, synced: false })
    expect(await migrated.transactions.get(loanId)).toMatchObject({ categoryId: PRESTADO_CATEGORY_ID, synced: false })
    expect(await migrated.budgets.get(loanBudgetId)).toMatchObject({ categoryId: PRESTADO_CATEGORY_ID, synced: false })
    expect(await migrated.categories.count()).toBe(1)
  })

  it('reads and writes a repayment linked to its loan', async () => {
    const database = createDatabase()
    const loan = withSyncFields({ type: 'expense' as const, amountCents: 10000, categoryId: PRESTADO_CATEGORY_ID, accountId: 'cash', debtorName: 'Juan', date: '2026-11-10' })
    const payment = withSyncFields({ type: 'debtPayment' as const, amountCents: 4000, accountId: 'bank', debtId: loan.id, note: 'Primer abono', date: '2026-12-05' })
    await database.transactions.bulkAdd([loan, payment])

    expect(await database.transactions.where('debtId').equals(loan.id).toArray()).toEqual([payment])
    expect(await database.transactions.get(payment.id)).toMatchObject({ type: 'debtPayment', debtId: loan.id, amountCents: 4000 })
  })
})
