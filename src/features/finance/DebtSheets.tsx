import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { AmountInput, Input } from '../../components/ui/Input'
import { Sheet } from '../../components/ui/Sheet'
import { db, withSyncFields } from '../../db/database'
import type { Account, Transaction } from '../../db/types'
import { activePaymentsForLoan, earliestPaymentDate, isLost, maxPaymentCents, paidCentsForLoan, paymentCountLabel, PRESTADO_CATEGORY_ID, type DebtSummary } from '../../lib/debts'
import { formatUsdCents, parseAmountCents } from '../../lib/money'

type LoanForm = { debtorName: string; amount: string; accountId: string; date: string; note: string }
type PaymentForm = { amount: string; accountId: string; date: string; note: string }

function localDate(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function formatDate(date: string): string {
  return new Intl.DateTimeFormat('es-SV', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${date}T12:00:00`))
}

function availableAccounts(accounts: readonly Account[], currentAccountId?: string): Account[] {
  return accounts
    .filter((account) => account.deletedAt === undefined && (!account.archived || account.id === currentAccountId))
    .sort((left, right) => left.name.localeCompare(right.name))
}

export function LoanSheet({ open, loan, accounts, transactions, onClose, onSaved, onDeleted, onReactivated }: {
  open: boolean
  loan: Transaction | null
  accounts: Account[]
  transactions: Transaction[]
  onClose: () => void
  onSaved: () => Promise<void>
  onDeleted: (loan: Transaction) => Promise<void>
  onReactivated: (loan: Transaction) => Promise<void>
}): JSX.Element {
  const [form, setForm] = useState<LoanForm>({ debtorName: '', amount: '', accountId: '', date: localDate(), note: '' })
  const [error, setError] = useState('')
  const isLostLoan = loan !== null && isLost(loan)
  const accountOptions = availableAccounts(accounts, loan?.accountId)

  useEffect(() => {
    if (!open) return
    setForm(loan
      ? { debtorName: loan.debtorName ?? '', amount: String(loan.amountCents / 100), accountId: loan.accountId ?? '', date: loan.date, note: loan.note ?? '' }
      : { debtorName: '', amount: '', accountId: availableAccounts(accounts)[0]?.id ?? '', date: localDate(), note: '' })
    setError('')
  }, [accounts, loan, open])

  async function save(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (isLostLoan) return
    const debtorName = form.debtorName.trim()
    const amountCents = parseAmountCents(form.amount)
    if (!debtorName) { setError('Escribe quién te debe.'); return }
    if (!amountCents || amountCents <= 0) { setError('Escribe un monto mayor que cero.'); return }
    if (!form.accountId) { setError('Elige una cuenta.'); return }
    if (loan) {
      const paidCents = paidCentsForLoan(transactions, loan.id)
      if (amountCents < paidCents) { setError(`No puedes bajar de lo ya abonado (${formatUsdCents(paidCents)}).`); return }
      const firstPayment = earliestPaymentDate(transactions, loan.id)
      if (firstPayment && form.date > firstPayment) { setError(`La fecha no puede ser posterior al primer abono (${formatDate(firstPayment)}).`); return }
      await db.transactions.update(loan.id, { debtorName, amountCents, accountId: form.accountId, date: form.date, note: form.note.trim() || undefined, updatedAt: new Date().toISOString(), synced: false })
    } else {
      await db.transactions.add(withSyncFields({ type: 'expense', amountCents, categoryId: PRESTADO_CATEGORY_ID, accountId: form.accountId, debtorName, note: form.note.trim() || undefined, date: form.date }))
    }
    await onSaved()
  }

  async function remove(): Promise<void> {
    if (!loan) return
    const payments = activePaymentsForLoan(transactions, loan.id)
    if (payments.length > 0) {
      setError(`Este préstamo tiene ${paymentCountLabel(payments.length)}. Borra primero los abonos.`)
      return
    }
    if (!window.confirm('¿Borrar este préstamo? Se quitará de Movimientos y de Me deben.')) return
    await onDeleted(loan)
  }

  if (isLostLoan && loan) {
    return <Sheet open={open} title={loan.debtorName ? `Préstamo a ${loan.debtorName}` : 'Préstamo'} onClose={onClose}>
      <p className="finance-empty">Este préstamo está dado por perdido. Reactívalo para editarlo o registrar abonos.</p>
      <div className="quick-entry__actions"><Button onClick={() => void onReactivated(loan)}>Reactivar</Button></div>
    </Sheet>
  }

  return <Sheet open={open} title={loan ? 'Editar préstamo' : 'Registrar préstamo'} onClose={onClose}>
    <form className="quick-entry" onSubmit={(event) => void save(event)}>
      <p className="finance-empty">También sirve si pagaste algo que no te correspondía.</p>
      <Input autoFocus label="Quién me debe" value={form.debtorName} onChange={(event) => setForm({ ...form, debtorName: event.target.value })} />
      <AmountInput label="Monto" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} inputMode="decimal" />
      <label className="field"><span>Cuenta de origen</span><select className="input" value={form.accountId} onChange={(event) => setForm({ ...form, accountId: event.target.value })}><option value="">Elige una cuenta</option>{accountOptions.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>
      <Input label="Fecha" type="date" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} />
      <Input label="Nota (opcional)" value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} />
      {error && <p className="field__error" role="alert">{error}</p>}
      <div className="quick-entry__actions">
        <Button type="submit" disabled={accountOptions.length === 0}>{loan ? 'Guardar cambios' : 'Registrar préstamo'}</Button>
        {loan && <Button type="button" variant="ghost" className="archive-button" onClick={() => void remove()}>Borrar préstamo</Button>}
      </div>
    </form>
  </Sheet>
}

export function PaymentSheet({ open, loan, payment, accounts, transactions, onClose, onSaved, onDeleted }: {
  open: boolean
  loan: Transaction | null
  payment: Transaction | null
  accounts: Account[]
  transactions: Transaction[]
  onClose: () => void
  onSaved: () => Promise<void>
  onDeleted: (payment: Transaction) => Promise<void>
}): JSX.Element {
  const [form, setForm] = useState<PaymentForm>({ amount: '', accountId: '', date: localDate(), note: '' })
  const [error, setError] = useState('')
  const isLostLoan = loan !== null && isLost(loan)
  const accountOptions = availableAccounts(accounts, payment?.accountId)
  const maxCents = loan ? maxPaymentCents(transactions, loan.id, payment?.id) : 0

  useEffect(() => {
    if (!open || !loan) return
    setForm(payment
      ? { amount: String(payment.amountCents / 100), accountId: payment.accountId ?? '', date: payment.date, note: payment.note ?? '' }
      : { amount: '', accountId: availableAccounts(accounts)[0]?.id ?? '', date: localDate(), note: '' })
    setError('')
  }, [accounts, loan, open, payment])

  async function save(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (!loan || isLostLoan) return
    const amountCents = parseAmountCents(form.amount)
    if (!amountCents || amountCents <= 0) { setError('Escribe un monto mayor que cero.'); return }
    if (amountCents > maxCents) { setError(`El máximo disponible es ${formatUsdCents(maxCents)}.`); return }
    if (!form.accountId) { setError('Elige la cuenta que recibe el abono.'); return }
    if (form.date < loan.date) { setError(`La fecha no puede ser anterior a la del préstamo (${formatDate(loan.date)}).`); return }
    if (payment) {
      await db.transactions.update(payment.id, { amountCents, accountId: form.accountId, date: form.date, note: form.note.trim() || undefined, updatedAt: new Date().toISOString(), synced: false })
    } else {
      await db.transactions.add(withSyncFields({ type: 'debtPayment', amountCents, accountId: form.accountId, debtId: loan.id, note: form.note.trim() || undefined, date: form.date }))
    }
    await onSaved()
  }

  async function remove(): Promise<void> {
    if (!payment) return
    if (!window.confirm('¿Borrar este abono? La deuda volverá a tener ese monto pendiente.')) return
    await onDeleted(payment)
  }

  if (!loan) return <Sheet open={open} title="Abono" onClose={onClose}><p className="finance-empty">No se encontró el préstamo de este abono.</p></Sheet>
  if (isLostLoan) return <Sheet open={open} title="Abono" onClose={onClose}><p className="finance-empty">Este préstamo está dado por perdido. Reactívalo para editar sus abonos.</p></Sheet>

  return <Sheet open={open} title={payment ? 'Editar abono' : `Abonar a ${loan.debtorName ?? 'quien te debe'}`} onClose={onClose}>
    <form className="quick-entry" onSubmit={(event) => void save(event)}>
      <p className="finance-empty">Máximo disponible: {formatUsdCents(maxCents)}.</p>
      <AmountInput autoFocus label="Monto" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} inputMode="decimal" />
      <label className="field"><span>Cuenta que recibe</span><select className="input" value={form.accountId} onChange={(event) => setForm({ ...form, accountId: event.target.value })}><option value="">Elige una cuenta</option>{accountOptions.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>
      <Input label="Fecha" type="date" min={loan.date} value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} />
      <Input label="Nota (opcional)" value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} />
      <p className="finance-empty">El abono reduce el gasto del período del préstamo. No cuenta como ingreso.</p>
      {error && <p className="field__error" role="alert">{error}</p>}
      <div className="quick-entry__actions">
        <Button type="submit" disabled={accountOptions.length === 0}>{payment ? 'Guardar cambios' : 'Registrar abono'}</Button>
        {payment && <Button type="button" variant="ghost" className="archive-button" onClick={() => void remove()}>Borrar abono</Button>}
      </div>
    </form>
  </Sheet>
}

export function DebtDetailSheet({ summary, accounts, onClose, onPay, onEditLoan, onEditPayment, onWriteOff, onReactivate, onDelete }: {
  summary: DebtSummary | null
  accounts: Account[]
  onClose: () => void
  onPay: (loan: Transaction) => void
  onEditLoan: (loan: Transaction) => void
  onEditPayment: (loan: Transaction, payment: Transaction) => void
  onWriteOff: (loan: Transaction) => Promise<void>
  onReactivate: (loan: Transaction) => Promise<void>
  onDelete: (loan: Transaction) => Promise<void>
}): JSX.Element {
  const [error, setError] = useState('')
  const status = summary?.status

  useEffect(() => { setError('') }, [summary?.loan.id])

  async function remove(): Promise<void> {
    if (!summary) return
    if (summary.payments.length > 0) {
      setError(`Este préstamo tiene ${paymentCountLabel(summary.payments.length)}. Borra primero los abonos.`)
      return
    }
    if (!window.confirm('¿Borrar este préstamo? Se quitará de Movimientos y de Me deben.')) return
    await onDelete(summary.loan)
  }

  async function writeOff(): Promise<void> {
    if (!summary) return
    if (!window.confirm('¿Dar por perdida esta deuda? Dejará de sumar al total pendiente y no moverá saldos.')) return
    await onWriteOff(summary.loan)
  }

  return <Sheet open={summary !== null} title={summary ? `Préstamo a ${summary.debtorName}` : 'Préstamo'} onClose={onClose}>
    {summary && <>
      <div className="debt-detail__stats">
        <div><span>Prestado</span><b className="money-value">{formatUsdCents(summary.principalCents)}</b></div>
        <div><span>Pagado</span><b className="money-value">{formatUsdCents(summary.paidCents)}</b></div>
        <div><span>Pendiente</span><b className="money-value">{formatUsdCents(summary.pendingCents)}</b></div>
      </div>
      <p className={`debt-detail__status debt-detail__status--${summary.status}`}>{status === 'active' ? 'Activa' : status === 'paid' ? 'Pagada' : 'Perdida'}</p>
      <div className="debt-detail__meta">
        <p><span>Fecha</span><b>{formatDate(summary.loan.date)}</b></p>
        <p><span>Cuenta de origen</span><b>{accounts.find((account) => account.id === summary.loan.accountId)?.name ?? 'Cuenta'}</b></p>
        {summary.loan.note && <p><span>Nota</span><b>{summary.loan.note}</b></p>}
      </div>
      <section className="debt-detail__payments" aria-labelledby="debt-payments-title">
        <h3 id="debt-payments-title">Abonos</h3>
        {summary.payments.length === 0 ? <p className="finance-empty">Todavía no hay abonos.</p> : summary.payments.map((payment) => {
          const content = <><span><strong>{formatDate(payment.date)}</strong><small>{accounts.find((account) => account.id === payment.accountId)?.name ?? 'Cuenta'}{payment.note ? ` · ${payment.note}` : ''}</small></span><b className="money-value">+{formatUsdCents(payment.amountCents)}</b></>
          return summary.status === 'lost'
            ? <div className="debt-payment-row" key={payment.id}>{content}</div>
            : <button type="button" className="debt-payment-row" key={payment.id} onClick={() => onEditPayment(summary.loan, payment)}>{content}</button>
        })}
      </section>
      {summary.status === 'lost' && <p className="finance-empty">Reactiva el préstamo para editar sus abonos.</p>}
      {error && <p className="field__error" role="alert">{error}</p>}
      <div className="debt-detail__actions">
        <Button onClick={() => onPay(summary.loan)} disabled={status !== 'active'}>Abonar</Button>
        <Button variant="secondary" onClick={() => onEditLoan(summary.loan)} disabled={status === 'lost'}>Editar préstamo</Button>
        {status === 'lost'
          ? <Button variant="secondary" onClick={() => void onReactivate(summary.loan)}>Reactivar</Button>
          : <Button variant="secondary" onClick={() => void writeOff()} disabled={status === 'paid'}>Dar por perdida</Button>}
        <Button variant="ghost" className="archive-button" onClick={() => void remove()}>Borrar préstamo</Button>
      </div>
    </>}
  </Sheet>
}
