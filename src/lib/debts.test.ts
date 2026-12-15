import { describe, expect, it } from 'vitest'
import type { Transaction } from '../db/types'
import {
  activePaymentsForLoan,
  debtAdjustmentForPeriodCents,
  debtSummaries,
  earliestPaymentDate,
  isDebtPayment,
  isLoan,
  isLost,
  maxPaymentCents,
  paidCentsForLoan,
  paymentCountLabel,
  pendingCentsForLoan,
  PRESTADO_CATEGORY_ID,
  totalPendingCents,
} from './debts'

function makeTransaction(overrides: Partial<Transaction> & Pick<Transaction, 'id' | 'type' | 'amountCents' | 'date'>): Transaction {
  return { createdAt: '', updatedAt: '', synced: false, ...overrides }
}

const loanJuan = makeTransaction({
  id: 'loan-juan',
  type: 'expense',
  amountCents: 10000,
  categoryId: PRESTADO_CATEGORY_ID,
  accountId: 'cash',
  debtorName: 'Juan',
  date: '2026-11-10',
})

const paymentJuanPartial = makeTransaction({
  id: 'payment-juan-1',
  type: 'debtPayment',
  amountCents: 4000,
  accountId: 'bank',
  debtId: 'loan-juan',
  date: '2026-12-05',
})

const paymentJuanRest = makeTransaction({
  id: 'payment-juan-2',
  type: 'debtPayment',
  amountCents: 6000,
  accountId: 'cash',
  debtId: 'loan-juan',
  date: '2026-12-20',
})

const loanAna = makeTransaction({
  id: 'loan-ana',
  type: 'expense',
  amountCents: 5000,
  categoryId: PRESTADO_CATEGORY_ID,
  accountId: 'cash',
  debtorName: 'Ana',
  date: '2026-10-01',
})

const cancelledPaymentAna = makeTransaction({
  id: 'payment-ana-deleted',
  type: 'debtPayment',
  amountCents: 1000,
  accountId: 'bank',
  debtId: 'loan-ana',
  date: '2026-10-15',
  deletedAt: '2026-10-16T10:00:00.000Z',
})

const normalExpense = makeTransaction({
  id: 'normal-expense',
  type: 'expense',
  amountCents: 2500,
  categoryId: 'food',
  accountId: 'cash',
  date: '2026-11-11',
})

describe('debt calculations', () => {
  it('recognises loans, repayments and written-off debts', () => {
    expect(isLoan(loanJuan)).toBe(true)
    expect(isLoan(normalExpense)).toBe(false)
    expect(isDebtPayment(paymentJuanPartial)).toBe(true)
    expect(isDebtPayment(loanJuan)).toBe(false)
    expect(isLost(loanJuan)).toBe(false)
    expect(isLost({ ...loanJuan, writtenOffAt: '2026-12-01T00:00:00.000Z' })).toBe(true)
    expect(isLost({ ...normalExpense, writtenOffAt: '2026-12-01T00:00:00.000Z' })).toBe(false)
  })

  it('sums active repayments and respects deleted ones', () => {
    const transactions = [loanJuan, paymentJuanPartial, paymentJuanRest, cancelledPaymentAna]
    expect(activePaymentsForLoan(transactions, loanJuan.id).map((payment) => payment.id)).toEqual(['payment-juan-1', 'payment-juan-2'])
    expect(paidCentsForLoan(transactions, loanJuan.id)).toBe(10000)
    expect(pendingCentsForLoan(transactions, loanJuan)).toBe(0)

    const withoutSecond = transactions.filter((transaction) => transaction.id !== paymentJuanRest.id)
    expect(paidCentsForLoan(withoutSecond, loanJuan.id)).toBe(4000)
    expect(pendingCentsForLoan(withoutSecond, loanJuan)).toBe(6000)
  })

  it('does not count a deleted repayment and never returns a negative pending amount', () => {
    const transactions = [loanAna, cancelledPaymentAna]
    expect(paidCentsForLoan(transactions, loanAna.id)).toBe(0)
    expect(pendingCentsForLoan(transactions, loanAna)).toBe(5000)

    const overpaid = [loanAna, makeTransaction({ id: 'over', type: 'debtPayment', amountCents: 7000, debtId: loanAna.id, date: '2026-10-02' })]
    expect(pendingCentsForLoan(overpaid, loanAna)).toBe(0)
  })

  it('calculates the maximum repayment for a new or edited payment', () => {
    const transactions = [loanJuan, paymentJuanPartial, paymentJuanRest]
    expect(maxPaymentCents(transactions, loanJuan.id)).toBe(0)
    expect(maxPaymentCents(transactions, loanJuan.id, paymentJuanRest.id)).toBe(6000)

    const partial = transactions.filter((transaction) => transaction.id !== paymentJuanRest.id)
    expect(maxPaymentCents(partial, loanJuan.id)).toBe(6000)
    expect(maxPaymentCents(partial, loanJuan.id, paymentJuanPartial.id)).toBe(10000)
  })

  it('returns a zero maximum for an unknown or written-off loan', () => {
    expect(maxPaymentCents([loanJuan], 'missing-loan')).toBe(0)
    expect(maxPaymentCents([{ ...loanJuan, writtenOffAt: '2026-12-01T00:00:00.000Z' }], loanJuan.id)).toBe(0)
  })

  it('labels one or several repayments without saying "1 abonos"', () => {
    expect(paymentCountLabel(1)).toBe('1 abono')
    expect(paymentCountLabel(2)).toBe('2 abonos')
  })

  it('finds the first active repayment date', () => {
    expect(earliestPaymentDate([loanJuan, paymentJuanRest, paymentJuanPartial], loanJuan.id)).toBe('2026-12-05')
    expect(earliestPaymentDate([loanJuan], loanJuan.id)).toBeUndefined()
    expect(earliestPaymentDate([loanAna, cancelledPaymentAna], loanAna.id)).toBeUndefined()
  })

  it('summarises active, paid and lost debts without mixing their pending totals', () => {
    const lostLoan = { ...loanAna, writtenOffAt: '2026-11-01T00:00:00.000Z' }
    const transactions = [loanJuan, paymentJuanPartial, paymentJuanRest, lostLoan, cancelledPaymentAna]

    const summaries = debtSummaries(transactions)
    expect(summaries.map((summary) => [summary.loan.id, summary.status, summary.pendingCents])).toEqual([
      ['loan-ana', 'lost', 5000],
      ['loan-juan', 'paid', 0],
    ])
    expect(totalPendingCents(transactions)).toBe(0)

    const withPartialJuan = debtSummaries([loanJuan, paymentJuanPartial, loanAna])
    expect(withPartialJuan.map((summary) => [summary.loan.id, summary.status, summary.pendingCents])).toEqual([
      ['loan-ana', 'active', 5000],
      ['loan-juan', 'active', 6000],
    ])
    expect(totalPendingCents([loanJuan, paymentJuanPartial, loanAna, cancelledPaymentAna])).toBe(11000)
  })

  it('keeps paid, pending and expense untouched when a debt is written off, and restores it when reactivated', () => {
    const active = [loanJuan, paymentJuanPartial]
    const lost = [{ ...loanJuan, writtenOffAt: '2026-12-10T00:00:00.000Z' }, paymentJuanPartial]

    const activeSummary = debtSummaries(active)[0]
    const lostSummary = debtSummaries(lost)[0]
    expect(activeSummary).toMatchObject({ principalCents: 10000, paidCents: 4000, pendingCents: 6000, status: 'active' })
    expect(lostSummary).toMatchObject({ principalCents: 10000, paidCents: 4000, pendingCents: 6000, status: 'lost' })
    expect(totalPendingCents(active)).toBe(6000)
    expect(totalPendingCents(lost)).toBe(0)
    expect(totalPendingCents(active)).toBe(6000)
  })

  it('measures the expense reduction caused by repayments in the loan period', () => {
    expect(debtAdjustmentForPeriodCents([loanJuan, normalExpense], '2026-11')).toBe(0)
    expect(debtAdjustmentForPeriodCents([loanJuan, paymentJuanPartial, normalExpense], '2026-11')).toBe(4000)
    expect(debtAdjustmentForPeriodCents([loanJuan, paymentJuanPartial, normalExpense], '2026-12')).toBe(0)
    expect(debtAdjustmentForPeriodCents([loanJuan, paymentJuanPartial, paymentJuanRest], '2026-11')).toBe(10000)
    expect(debtAdjustmentForPeriodCents([loanJuan, cancelledPaymentAna, cancelledPaymentAna], '2026-10')).toBe(0)
  })

  it('does not count deleted loans or repayments in summaries or adjustments', () => {
    const deletedLoan = { ...loanJuan, deletedAt: '2026-11-12T00:00:00.000Z' }
    const transactions = [deletedLoan, paymentJuanPartial, loanAna, cancelledPaymentAna]
    expect(debtSummaries(transactions).map((summary) => summary.loan.id)).toEqual(['loan-ana'])
    expect(totalPendingCents(transactions)).toBe(5000)
    expect(debtAdjustmentForPeriodCents(transactions, '2026-11')).toBe(0)
    expect(debtAdjustmentForPeriodCents(transactions, '2026-10')).toBe(0)
  })
})
