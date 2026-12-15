import type { Transaction } from '../db/types'
import { financePeriod } from './period'

/** Categoría del sistema que usan todos los préstamos. */
export const PRESTADO_CATEGORY_ID = 'd0c00000-0000-4000-8000-000000000007'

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

function isActive(transaction: Transaction): boolean {
  return transaction.deletedAt === undefined
}

export function isLoan(transaction: Transaction): boolean {
  return transaction.type === 'expense' && transaction.debtorName !== undefined
}

export function isDebtPayment(transaction: Transaction): boolean {
  return transaction.type === 'debtPayment'
}

/** Texto del conteo de abonos para los mensajes de bloqueo. */
export function paymentCountLabel(count: number): string {
  return count === 1 ? '1 abono' : `${count} abonos`
}

export function isLost(transaction: Transaction): boolean {
  return isLoan(transaction) && transaction.writtenOffAt !== undefined
}

/** Abonos activos de un préstamo, del más antiguo al más nuevo. */
export function activePaymentsForLoan(transactions: readonly Transaction[], loanId: string): Transaction[] {
  return transactions
    .filter((transaction) => isActive(transaction) && isDebtPayment(transaction) && transaction.debtId === loanId)
    .sort((left, right) => left.date.localeCompare(right.date) || left.updatedAt.localeCompare(right.updatedAt))
}

export function paidCentsForLoan(transactions: readonly Transaction[], loanId: string): number {
  return activePaymentsForLoan(transactions, loanId).reduce((total, payment) => total + payment.amountCents, 0)
}

export function pendingCentsForLoan(transactions: readonly Transaction[], loan: Transaction): number {
  return Math.max(0, loan.amountCents - paidCentsForLoan(transactions, loan.id))
}

/**
 * Monto máximo que se puede registrar en un abono.
 * Al editar se excluye el abono actual para no contarlo dos veces.
 * Una deuda perdida no admite abonos: devuelve 0.
 */
export function maxPaymentCents(transactions: readonly Transaction[], loanId: string, excludePaymentId?: string): number {
  const loan = transactions.find((transaction) => transaction.id === loanId && isActive(transaction) && isLoan(transaction))
  if (!loan || isLost(loan)) return 0
  const paid = activePaymentsForLoan(transactions, loanId)
    .filter((payment) => payment.id !== excludePaymentId)
    .reduce((total, payment) => total + payment.amountCents, 0)
  return Math.max(0, loan.amountCents - paid)
}

/** Fecha del primer abono activo, para no mover el préstamo después de un abono. */
export function earliestPaymentDate(transactions: readonly Transaction[], loanId: string): string | undefined {
  return activePaymentsForLoan(transactions, loanId)[0]?.date
}

export function debtSummaries(transactions: readonly Transaction[]): DebtSummary[] {
  return transactions
    .filter((transaction) => isActive(transaction) && isLoan(transaction))
    .map((loan) => {
      const payments = activePaymentsForLoan(transactions, loan.id)
      const paidCents = payments.reduce((total, payment) => total + payment.amountCents, 0)
      const pendingCents = Math.max(0, loan.amountCents - paidCents)
      const status: DebtStatus = loan.writtenOffAt !== undefined ? 'lost' : pendingCents === 0 ? 'paid' : 'active'
      return {
        loan,
        debtorName: loan.debtorName ?? 'Alguien',
        principalCents: loan.amountCents,
        paidCents,
        pendingCents,
        payments,
        status,
      }
    })
    .sort((left, right) => left.loan.date.localeCompare(right.loan.date) || left.loan.createdAt.localeCompare(right.loan.createdAt))
}

export function totalPendingCents(transactions: readonly Transaction[]): number {
  return debtSummaries(transactions)
    .filter((summary) => summary.status === 'active')
    .reduce((total, summary) => total + summary.pendingCents, 0)
}

/**
 * Parte del gasto del período que se descontó por abonos a préstamos de ese período.
 * Es la diferencia entre el gasto bruto y el gasto efectivo que usan Resumen y Presupuesto.
 */
export function debtAdjustmentForPeriodCents(transactions: readonly Transaction[], periodKey: string, startDay = 1): number {
  const period = financePeriod(periodKey, startDay)
  return transactions
    .filter((transaction) => isActive(transaction) && isLoan(transaction))
    .filter((loan) => loan.date >= period.start && loan.date < period.endExclusive)
    .reduce((total, loan) => total + Math.min(loan.amountCents, paidCentsForLoan(transactions, loan.id)), 0)
}
