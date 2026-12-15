import { describe, expect, it } from 'vitest'
import type { Account, Budget, Category, Transaction } from '../db/types'
import { accountBalanceCents, availableCents, availablePerDayCents, availablePerDayForPeriodCents, budgetStatus, categoryBudgetLimitCents, categoriesByUsage, categoryBudgetSummaries, copyPreviousPeriodBudgetValues, daysRemainingInMonth, effectiveExpenseTransactions, expenseByCategoryCents, financeOverview, totalActiveAccountBalanceCents, totalBudgetLimitCents, totalByTypeCents, transactionsForMonth, transactionsForPeriod } from './budget'
import { PRESTADO_CATEGORY_ID } from './debts'

const account: Account = { id: 'cash', name: 'Efectivo', kind: 'cash', openingBalanceCents: 0, archived: false, createdAt: '', updatedAt: '', synced: false }
const transactions: Transaction[] = [
  { id: 'income', type: 'income', amountCents: 10000, categoryId: 'salary', accountId: 'cash', date: '2026-11-01', createdAt: '', updatedAt: '', synced: false },
  { id: 'expense', type: 'expense', amountCents: 2500, categoryId: 'food', accountId: 'cash', date: '2026-11-02', createdAt: '', updatedAt: '', synced: false },
  { id: 'transfer', type: 'transfer', amountCents: 1000, accountId: 'cash', transferAccountId: 'bank', date: '2026-11-03', createdAt: '', updatedAt: '', synced: false },
  { id: 'deleted', type: 'expense', amountCents: 999, categoryId: 'food', accountId: 'cash', date: '2026-11-03', createdAt: '', updatedAt: '', deletedAt: '2026-11-03T10:00:00.000Z', synced: false },
  { id: 'previous-month', type: 'expense', amountCents: 500, categoryId: 'food', accountId: 'cash', date: '2026-10-31', createdAt: '', updatedAt: '', synced: false },
]

const categories: Category[] = [
  { id: 'food', name: 'Comida', kind: 'expense', sortOrder: 0, createdAt: '', updatedAt: '', synced: false },
  { id: 'transport', name: 'Transporte', kind: 'expense', sortOrder: 1, createdAt: '', updatedAt: '', synced: false },
]

const budgets: Budget[] = [
  { id: 'total', month: '2026-11', limitCents: 8000, createdAt: '', updatedAt: '', synced: false },
  { id: 'food', month: '2026-11', categoryId: 'food', limitCents: 3000, createdAt: '', updatedAt: '', synced: false },
  { id: 'oct-total', month: '2026-10', limitCents: 7000, createdAt: '', updatedAt: '', synced: false },
  { id: 'oct-food', month: '2026-10', categoryId: 'food', limitCents: 2500, createdAt: '', updatedAt: '', synced: false },
  { id: 'deleted-food', month: '2026-11', categoryId: 'food', limitCents: 9999, createdAt: '', updatedAt: '', deletedAt: '2026-11-01T00:00:00.000Z', synced: false },
]

describe('budget calculations', () => {
  it('does not count transfers or logically deleted movements as income or expense', () => {
    const november = transactionsForMonth(transactions, '2026-11')
    expect(totalByTypeCents(november, 'income')).toBe(10000)
    expect(totalByTypeCents(november, 'expense')).toBe(2500)
    expect(expenseByCategoryCents(november, 'food')).toBe(2500)
    expect(availableCents(8000, november)).toBe(5500)
  })

  it('calculates account balance from movements and permits negative card balances', () => {
    expect(accountBalanceCents(account, transactions)).toBe(6000)
    expect(accountBalanceCents({ ...account, id: 'bank', kind: 'bank' }, transactions)).toBe(1000)
    expect(accountBalanceCents({ ...account, id: 'card', kind: 'card' }, [{ ...transactions[1], accountId: 'card', amountCents: 3500 }])).toBe(-3500)
  })

  it('uses at least one day at the end of a month', () => {
    expect(daysRemainingInMonth(new Date(2026, 1, 28))).toBe(1)
    expect(daysRemainingInMonth(new Date(2026, 2, 1))).toBe(31)
    expect(availablePerDayCents(-100, 0)).toBe(-100)
  })

  it('orders category chips by active movement use', () => {
    const usageCategories: Category[] = [
      { id: 'food', name: 'Comida', kind: 'expense', sortOrder: 1, createdAt: '', updatedAt: '', synced: false },
      { id: 'transport', name: 'Transporte', kind: 'expense', sortOrder: 0, createdAt: '', updatedAt: '', synced: false },
    ]
    const mismatchedIncome: Transaction = { ...transactions[0], id: 'wrong-kind', categoryId: 'transport' }
    expect(categoriesByUsage(usageCategories, [...transactions, mismatchedIncome], 'expense').map((category) => category.id)).toEqual(['food', 'transport'])
  })

  it('uses the shared financial period for movements and daily availability', () => {
    expect(transactionsForPeriod(transactions, '2026-10', 5).map((transaction) => transaction.id)).toEqual(['income', 'expense', 'transfer', 'previous-month'])
    expect(transactionsForPeriod(transactions, '2026-11', 5)).toEqual([])
    expect(availablePerDayForPeriodCents(3100, '2026-11-30', 5)).toBe(620)
  })

  it('calculates total and category budgets without counting deleted records or transfers', () => {
    const november = transactionsForMonth(transactions, '2026-11')
    expect(totalBudgetLimitCents(budgets, '2026-11')).toBe(8000)
    expect(categoryBudgetLimitCents(budgets, '2026-11', 'food')).toBe(3000)
    expect(categoryBudgetLimitCents(budgets, '2026-11', 'transport')).toBeNull()
    expect(categoryBudgetSummaries(categories, budgets, november, '2026-11')).toEqual([
      { categoryId: 'food', limitCents: 3000, spentCents: 2500, remainingCents: 500, progress: 2500 / 3000, status: 'warning' },
      { categoryId: 'transport', limitCents: null, spentCents: 0, remainingCents: null, progress: 0, status: 'none' },
    ])
    expect(availableCents(8000, november)).toBe(5500)
  })

  it('reports zero, warning and exceeded category limits', () => {
    expect(budgetStatus(0, 0).status).toBe('normal')
    expect(budgetStatus(0, 1)).toMatchObject({ progress: 1, status: 'exceeded' })
    expect(budgetStatus(1000, 800).status).toBe('warning')
    expect(budgetStatus(1000, 1001)).toMatchObject({ remainingCents: -1, progress: 1, status: 'exceeded' })
  })

  it('copies active budget values from the immediately previous period', () => {
    expect(copyPreviousPeriodBudgetValues(budgets, '2026-11')).toEqual([
      { month: '2026-11', categoryId: undefined, limitCents: 7000 },
      { month: '2026-11', categoryId: 'food', limitCents: 2500 },
    ])
  })

  it('sums only active, unarchived account balances', () => {
    expect(totalActiveAccountBalanceCents([
      account,
      { ...account, id: 'bank', archived: false },
      { ...account, id: 'archived', archived: true },
      { ...account, id: 'deleted-account', deletedAt: '2026-11-01T00:00:00.000Z' },
    ], transactions)).toBe(7000)
  })

  it('builds one overview from the shared period without counting transfers as income or expense', () => {
    const overview = financeOverview({ accounts: [account, { ...account, id: 'bank' }], budgets, categories, transactions, today: '2026-11-03' })
    expect(overview).toMatchObject({ periodKey: '2026-11', availableCents: 7000, availablePerDayCents: 250, totalBalanceCents: 7000, incomeCents: 10000, expenseCents: 2500 })
    expect(overview.alerts.map((alert) => alert.categoryId)).toEqual(['food'])
    expect(overview.recentTransactions.map((transaction) => transaction.id)).toEqual(['transfer', 'expense', 'income', 'previous-month'])
  })

  it('availableCents equals total account balance: only income', () => {
    const incomeOnly: Transaction[] = [
      { id: 'inc1', type: 'income', amountCents: 5000, categoryId: 'salary', accountId: 'cash', date: '2026-11-05', createdAt: '', updatedAt: '', synced: false },
    ]
    const overview = financeOverview({ accounts: [account], budgets: [], categories: [], transactions: incomeOnly, today: '2026-11-05' })
    expect(overview.availableCents).toBe(5000)
    expect(overview.totalBalanceCents).toBe(5000)
  })

  it('availableCents equals total account balance: income and expenses', () => {
    const mixed: Transaction[] = [
      { id: 'inc1', type: 'income', amountCents: 10000, categoryId: 'salary', accountId: 'cash', date: '2026-11-01', createdAt: '', updatedAt: '', synced: false },
      { id: 'exp1', type: 'expense', amountCents: 3000, categoryId: 'food', accountId: 'cash', date: '2026-11-02', createdAt: '', updatedAt: '', synced: false },
    ]
    const overview = financeOverview({ accounts: [account], budgets: [], categories: [], transactions: mixed, today: '2026-11-02' })
    expect(overview.availableCents).toBe(7000)
    expect(overview.totalBalanceCents).toBe(7000)
  })

  it('availableCents negative when expenses exceed income', () => {
    const negative: Transaction[] = [
      { id: 'inc1', type: 'income', amountCents: 2000, categoryId: 'salary', accountId: 'cash', date: '2026-11-01', createdAt: '', updatedAt: '', synced: false },
      { id: 'exp1', type: 'expense', amountCents: 5000, categoryId: 'food', accountId: 'cash', date: '2026-11-02', createdAt: '', updatedAt: '', synced: false },
    ]
    const overview = financeOverview({ accounts: [account], budgets: [], categories: [], transactions: negative, today: '2026-11-02' })
    expect(overview.availableCents).toBe(-3000)
    expect(overview.totalBalanceCents).toBe(-3000)
  })

  it('availablePerDayCents on last day of period uses one day', () => {
    const mixed: Transaction[] = [
      { id: 'inc1', type: 'income', amountCents: 3000, categoryId: 'salary', accountId: 'cash', date: '2026-11-01', createdAt: '', updatedAt: '', synced: false },
    ]
    const overview = financeOverview({ accounts: [account], budgets: [], categories: [], transactions: mixed, today: '2026-11-30', startDay: 1 })
    expect(overview.availableCents).toBe(3000)
    expect(overview.availablePerDayCents).toBe(3000)
  })

  it('availablePerDayCents clamps to at least one day when days remaining is zero', () => {
    expect(availablePerDayCents(3000, 0)).toBe(3000)
    expect(availablePerDayCents(-100, 0)).toBe(-100)
  })
})

describe('debt adjustments in budget and summary', () => {
  const cash: Account = { id: 'cash', name: 'Efectivo', kind: 'cash', openingBalanceCents: 0, archived: false, createdAt: '', updatedAt: '', synced: false }
  const bank: Account = { ...cash, id: 'bank', name: 'Banco', kind: 'bank' }
  const savings: Account = { ...cash, id: 'savings', name: 'Ahorro', kind: 'savings' }
  const debtCategories: Category[] = [
    { id: PRESTADO_CATEGORY_ID, name: 'Prestado', kind: 'expense', sortOrder: 6, createdAt: '', updatedAt: '', synced: false },
    { id: 'food', name: 'Comida', kind: 'expense', sortOrder: 0, createdAt: '', updatedAt: '', synced: false },
  ]

  const loan: Transaction = {
    id: 'loan',
    type: 'expense',
    amountCents: 10000,
    categoryId: PRESTADO_CATEGORY_ID,
    accountId: 'cash',
    debtorName: 'Juan',
    date: '2026-11-10',
    createdAt: '',
    updatedAt: '',
    synced: false,
  }
  const payment: Transaction = {
    id: 'payment',
    type: 'debtPayment',
    amountCents: 4000,
    accountId: 'bank',
    debtId: 'loan',
    date: '2026-12-05',
    createdAt: '',
    updatedAt: '',
    synced: false,
  }

  it('nets loans by all their repayments and excludes repayments from the period expense', () => {
    const transactions = [loan, payment]
    expect(effectiveExpenseTransactions(transactions, '2026-11')).toEqual([{ ...loan, amountCents: 6000 }])
    expect(effectiveExpenseTransactions(transactions, '2026-12')).toEqual([])
    expect(totalByTypeCents(transactionsForPeriod(transactions, '2026-12'), 'expense')).toBe(0)
    expect(totalByTypeCents(transactionsForPeriod(transactions, '2026-12'), 'income')).toBe(0)
    expect(totalByTypeCents(transactionsForPeriod(transactions, '2026-11'), 'expense')).toBe(10000)
  })

  it('drops a fully repaid loan from the period expense', () => {
    const fullPayment = { ...payment, amountCents: 10000 }
    const transactions = [loan, fullPayment]
    expect(effectiveExpenseTransactions(transactions, '2026-11')).toEqual([])
    expect(totalByTypeCents(effectiveExpenseTransactions(transactions, '2026-11'), 'expense')).toBe(0)
    expect(expenseByCategoryCents(effectiveExpenseTransactions(transactions, '2026-11'), PRESTADO_CATEGORY_ID)).toBe(0)
  })

  it('brings the expense back when a repayment is deleted', () => {
    const deletedPayment = { ...payment, deletedAt: '2026-12-06T00:00:00.000Z' }
    const transactions = [loan, deletedPayment]
    expect(effectiveExpenseTransactions(transactions, '2026-11')).toEqual([loan])
    expect(totalByTypeCents(effectiveExpenseTransactions(transactions, '2026-11'), 'expense')).toBe(10000)
  })

  it('adds repayments to the receiving account only', () => {
    const transactions = [loan, payment]
    expect(accountBalanceCents(cash, transactions)).toBe(-10000)
    expect(accountBalanceCents(bank, transactions)).toBe(4000)
    expect(accountBalanceCents(savings, transactions)).toBe(0)
    expect(totalActiveAccountBalanceCents([cash, bank, savings], transactions)).toBe(-6000)
  })

  it('builds a coherent overview for the loan period and the repayment period', () => {
    const transactions = [loan, payment]
    const november = financeOverview({ accounts: [cash, bank], budgets: [], categories: debtCategories, transactions, today: '2026-11-10' })
    expect(november).toMatchObject({ periodKey: '2026-11', availableCents: -6000, totalBalanceCents: -6000, incomeCents: 0, expenseCents: 6000, debtAdjustmentCents: 4000 })

    const december = financeOverview({ accounts: [cash, bank], budgets: [], categories: debtCategories, transactions, today: '2026-12-05' })
    expect(december).toMatchObject({ periodKey: '2026-12', availableCents: -6000, incomeCents: 0, expenseCents: 0, debtAdjustmentCents: 0 })
  })

  it('uses the same effective expense for the summary and the category budget', () => {
    const transactions = [loan, payment]
    const november = financeOverview({ accounts: [cash, bank], budgets: [], categories: debtCategories, transactions, today: '2026-11-10' })
    const summaries = categoryBudgetSummaries(debtCategories, [{ id: 'prestado-budget', month: '2026-11', categoryId: PRESTADO_CATEGORY_ID, limitCents: 5000, createdAt: '', updatedAt: '', synced: false }], effectiveExpenseTransactions(transactions, '2026-11'), '2026-11')
    expect(summaries.find((summary) => summary.categoryId === PRESTADO_CATEGORY_ID)).toMatchObject({ spentCents: 6000, status: 'exceeded' })
    expect(november.expenseCents).toBe(summaries.reduce((total, summary) => total + (summary.categoryId === PRESTADO_CATEGORY_ID ? summary.spentCents : 0), 0))
  })

  it('keeps the expense and budget unchanged when a debt is written off', () => {
    const lostLoan = { ...loan, writtenOffAt: '2026-12-01T00:00:00.000Z' }
    const transactions = [lostLoan, payment]
    const overview = financeOverview({ accounts: [cash, bank], budgets: [], categories: debtCategories, transactions, today: '2026-11-10' })
    expect(overview.expenseCents).toBe(6000)
    expect(overview.debtAdjustmentCents).toBe(4000)
    expect(effectiveExpenseTransactions(transactions, '2026-11')).toEqual([{ ...lostLoan, amountCents: 6000 }])
  })

  it('leaves normal movements untouched', () => {
    const normal: Transaction = { id: 'food', type: 'expense', amountCents: 3000, categoryId: 'food', accountId: 'cash', date: '2026-11-12', createdAt: '', updatedAt: '', synced: false }
    const income: Transaction = { id: 'salary', type: 'income', amountCents: 20000, categoryId: 'salary', accountId: 'bank', date: '2026-11-01', createdAt: '', updatedAt: '', synced: false }
    const transactions = [normal, income, loan, payment]
    expect(effectiveExpenseTransactions(transactions, '2026-11')).toEqual([normal, income, { ...loan, amountCents: 6000 }])
    const overview = financeOverview({ accounts: [cash, bank], budgets: [], categories: debtCategories, transactions, today: '2026-11-12' })
    expect(overview).toMatchObject({ incomeCents: 20000, expenseCents: 9000, debtAdjustmentCents: 4000, availableCents: 11000 })
  })
})
