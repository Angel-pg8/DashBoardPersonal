import { useMemo, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { db } from '../../db/database'
import type { Account, Transaction } from '../../db/types'
import { debtSummaries, isLoan, totalPendingCents, type DebtSummary } from '../../lib/debts'
import { formatUsdCents } from '../../lib/money'
import type { ToastAction, ToastNotice } from '../../lib/toast'
import { DebtDetailSheet, LoanSheet, PaymentSheet } from './DebtSheets'

type PaymentTarget = { loanId: string; paymentId?: string }

function shortDate(date: string): string {
  return new Intl.DateTimeFormat('es-SV', { day: 'numeric', month: 'short' }).format(new Date(`${date}T12:00:00`))
}

function statusLabel(status: DebtSummary['status']): string {
  return status === 'active' ? 'Activa' : status === 'paid' ? 'Pagada' : 'Perdida'
}

function DebtRow({ summary, onOpen }: { summary: DebtSummary; onOpen: () => void }): JSX.Element {
  return <button type="button" className="debt-row" onClick={onOpen}>
    <span className="debt-row__copy">
      <strong>{summary.debtorName}</strong>
      <small>Pagado {formatUsdCents(summary.paidCents)} de {formatUsdCents(summary.principalCents)} · Desde {shortDate(summary.loan.date)}</small>
      {summary.loan.note && <small className="debt-row__note">{summary.loan.note}</small>}
    </span>
    <span className="debt-row__amount">
      <b className="money-value">{formatUsdCents(summary.pendingCents)}</b>
      <small className={`debt-status debt-status--${summary.status}`}>{statusLabel(summary.status)}</small>
    </span>
  </button>
}

export function DebtSection({ accounts, transactions, onReload, onToast }: {
  accounts: Account[]
  transactions: Transaction[]
  onReload: () => Promise<void>
  onToast: (toast: ToastNotice) => void
}): JSX.Element {
  const [creatingLoan, setCreatingLoan] = useState(false)
  const [detailLoanId, setDetailLoanId] = useState<string | null>(null)
  const [editingLoanId, setEditingLoanId] = useState<string | null>(null)
  const [paymentTarget, setPaymentTarget] = useState<PaymentTarget | null>(null)

  const summaries = useMemo(() => debtSummaries(transactions), [transactions])
  const active = summaries.filter((summary) => summary.status === 'active')
  const paid = summaries.filter((summary) => summary.status === 'paid')
  const lost = summaries.filter((summary) => summary.status === 'lost')
  const totalPending = useMemo(() => totalPendingCents(transactions), [transactions])
  const activeAccounts = useMemo(() => accounts.filter((account) => account.deletedAt === undefined && !account.archived), [accounts])

  const detailSummary = summaries.find((summary) => summary.loan.id === detailLoanId) ?? null
  const editingLoan = editingLoanId ? transactions.find((transaction) => transaction.id === editingLoanId && isLoan(transaction)) ?? null : null
  const paymentLoan = paymentTarget ? transactions.find((transaction) => transaction.id === paymentTarget.loanId && isLoan(transaction)) ?? null : null
  const editingPayment = paymentTarget?.paymentId ? transactions.find((transaction) => transaction.id === paymentTarget.paymentId) ?? null : null

  function notify(transactionId: string, message: string, action: ToastAction): void {
    onToast({ id: crypto.randomUUID(), transactionId, message, action })
  }

  function openNewLoan(): void {
    setEditingLoanId(null)
    setCreatingLoan(true)
  }

  function closeLoanSheet(): void {
    setCreatingLoan(false)
    setEditingLoanId(null)
  }

  function openEditLoan(loan: Transaction): void {
    setDetailLoanId(null)
    setCreatingLoan(false)
    setEditingLoanId(loan.id)
  }

  function openPayment(loan: Transaction, payment?: Transaction): void {
    setDetailLoanId(null)
    setPaymentTarget({ loanId: loan.id, paymentId: payment?.id })
  }

  async function afterLoanSaved(): Promise<void> {
    closeLoanSheet()
    await onReload()
  }

  async function afterPaymentSaved(): Promise<void> {
    setPaymentTarget(null)
    await onReload()
  }

  async function writeOff(loan: Transaction): Promise<void> {
    const now = new Date().toISOString()
    await db.transactions.update(loan.id, { writtenOffAt: now, updatedAt: now, synced: false })
    notify(loan.id, 'Préstamo dado por perdido.', 'unwriteOff')
    await onReload()
  }

  async function reactivate(loan: Transaction): Promise<void> {
    const now = new Date().toISOString()
    await db.transactions.update(loan.id, { writtenOffAt: undefined, updatedAt: now, synced: false })
    notify(loan.id, 'Préstamo reactivado.', 'writeOff')
    await onReload()
  }

  async function deleteLoan(loan: Transaction): Promise<void> {
    const now = new Date().toISOString()
    await db.transactions.update(loan.id, { deletedAt: now, updatedAt: now, synced: false })
    closeLoanSheet()
    setDetailLoanId(null)
    notify(loan.id, 'Préstamo eliminado.', 'restore')
    await onReload()
  }

  async function deletePayment(payment: Transaction): Promise<void> {
    const now = new Date().toISOString()
    await db.transactions.update(payment.id, { deletedAt: now, updatedAt: now, synced: false })
    setPaymentTarget(null)
    notify(payment.id, 'Abono eliminado.', 'restore')
    await onReload()
  }

  return <section className="debt-section" aria-labelledby="debt-title">
    <div className="finance-section-header debt-section__header">
      <div><h2 id="debt-title">Me deben</h2><p>Lo que prestaste, sin contarlo como ingreso cuando te devuelven.</p></div>
      <Button onClick={openNewLoan} disabled={activeAccounts.length === 0}>Registrar préstamo</Button>
    </div>
    <div className="debt-total"><span>Total pendiente</span><b className="money-value">{formatUsdCents(totalPending)}</b></div>
    {activeAccounts.length === 0 && <p className="finance-page__hint">Crea una cuenta para registrar préstamos.</p>}
    {active.length === 0
      ? <p className="finance-empty">Nadie te debe nada.</p>
      : <div className="debt-list">{active.map((summary) => <DebtRow key={summary.loan.id} summary={summary} onOpen={() => setDetailLoanId(summary.loan.id)} />)}</div>}
    {paid.length > 0 && <details className="debt-archive"><summary>Pagadas ({paid.length})</summary><div className="debt-list">{paid.map((summary) => <DebtRow key={summary.loan.id} summary={summary} onOpen={() => setDetailLoanId(summary.loan.id)} />)}</div></details>}
    {lost.length > 0 && <details className="debt-archive"><summary>Perdidas ({lost.length})</summary><div className="debt-list">{lost.map((summary) => <DebtRow key={summary.loan.id} summary={summary} onOpen={() => setDetailLoanId(summary.loan.id)} />)}</div></details>}

    <DebtDetailSheet
      summary={detailSummary}
      accounts={accounts}
      onClose={() => setDetailLoanId(null)}
      onPay={(loan) => openPayment(loan)}
      onEditLoan={openEditLoan}
      onEditPayment={(loan, payment) => openPayment(loan, payment)}
      onWriteOff={writeOff}
      onReactivate={reactivate}
      onDelete={deleteLoan}
    />
    <LoanSheet
      open={creatingLoan || editingLoan !== null}
      loan={editingLoan}
      accounts={accounts}
      transactions={transactions}
      onClose={closeLoanSheet}
      onSaved={afterLoanSaved}
      onDeleted={deleteLoan}
      onReactivated={reactivate}
    />
    <PaymentSheet
      open={paymentTarget !== null && paymentLoan !== null}
      loan={paymentLoan}
      payment={editingPayment}
      accounts={accounts}
      transactions={transactions}
      onClose={() => setPaymentTarget(null)}
      onSaved={afterPaymentSaved}
      onDeleted={deletePayment}
    />
  </section>
}
