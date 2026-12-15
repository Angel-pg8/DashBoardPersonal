import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { AmountInput, Input } from '../../components/ui/Input'
import { Sheet } from '../../components/ui/Sheet'
import { Tabs } from '../../components/ui/Tabs'
import { db, withSyncFields } from '../../db/database'
import type { Account, AccountKind, Budget, Category, EntryType, Transaction } from '../../db/types'
import { accountBalanceCents } from '../../lib/budget'
import { formatUsdCents, parseSignedAmountCents } from '../../lib/money'
import { MovementsSection } from './MovementsSection'
import { BudgetSection } from './BudgetSection'
import { SummarySection } from './SummarySection'
import { DebtSection } from './DebtSection'
import { EmptyState } from '../../components/ui/EmptyState'
import type { ToastNotice } from '../../lib/toast'

type AccountForm = { name: string; kind: AccountKind; openingBalance: string }
type FinanceTab = 'summary' | 'movements' | 'budget' | 'accounts'

const financeTabs = [{ id: 'summary', label: 'Resumen' }, { id: 'movements', label: 'Movimientos' }, { id: 'budget', label: 'Presupuesto' }, { id: 'accounts', label: 'Cuentas' }]

function localDate(date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function accountKindLabel(kind: AccountKind): string {
  return { cash: 'Efectivo', bank: 'Banco', savings: 'Ahorro', card: 'Tarjeta' }[kind]
}

export function FinancePage({ onQuickEntry, refreshKey, periodStartDay, onPeriodStartDayChange, onToast }: { onQuickEntry: (type?: EntryType) => void; refreshKey: number; periodStartDay: number; onPeriodStartDayChange: (day: number) => void; onToast: (toast: ToastNotice) => void }): JSX.Element {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [budgets, setBudgets] = useState<Budget[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [accountEditor, setAccountEditor] = useState<Account | null | 'new'>(null)
  const [tab, setTab] = useState<FinanceTab>('summary')

  const reload = useCallback(async () => {
    const [nextAccounts, nextBudgets, nextCategories, nextTransactions] = await Promise.all([
      db.accounts.toArray(), db.budgets.toArray(), db.categories.toArray(), db.transactions.toArray(),
    ])
    setAccounts(nextAccounts)
    setBudgets(nextBudgets)
    setCategories(nextCategories)
    setTransactions(nextTransactions)
  }, [])

  useEffect(() => { void reload() }, [reload, refreshKey])

  const activeAccounts = useMemo(() => accounts.filter((account) => account.deletedAt === undefined && !account.archived).sort((left, right) => left.name.localeCompare(right.name)), [accounts])
  const accountRows = useMemo(() => activeAccounts.map((account) => ({ account, balanceCents: accountBalanceCents(account, transactions) })), [activeAccounts, transactions])

  return (
    <div className="page finance-page">
      <div className="finance-page__heading"><div><h1 className="page__title">Finanzas.</h1><p className="page__intro">Registra lo de hoy sin perder el ritmo.</p></div><Button className="finance-page__add" onClick={() => onQuickEntry()}>Agregar gasto</Button></div>
      <Tabs tabs={financeTabs} value={tab} onChange={(nextTab) => setTab(nextTab as FinanceTab)} />
      {tab === 'summary' && <SummarySection accounts={accounts} budgets={budgets} categories={categories} transactions={transactions} today={localDate()} startDay={periodStartDay} onQuickEntry={onQuickEntry} afterStats={<DebtSection accounts={accounts} transactions={transactions} onReload={reload} onToast={onToast} />} />}
      {tab === 'accounts' && <><Card className="finance-accounts">
        <div className="finance-section-header"><div><h2>Cuentas</h2><p>El saldo sale de tus movimientos.</p></div><div className="finance-section-header__actions"><Button variant="secondary" onClick={() => onQuickEntry('transfer')}>Transferir</Button><Button variant="ghost" onClick={() => setAccountEditor('new')}>Nueva cuenta</Button></div></div>
        {accountRows.length === 0 ? <EmptyState title="Aún no hay cuentas." description="Crea la primera para registrar tus movimientos." /> : <div className="account-list">{accountRows.map(({ account, balanceCents }) => <button className="account-row" key={account.id} onClick={() => setAccountEditor(account)}><span><strong>{account.name}</strong><small>{accountKindLabel(account.kind)}</small></span><b className="money-value">{formatUsdCents(balanceCents)}</b></button>)}</div>}
      </Card><p className="finance-page__hint">Toca una cuenta para editarla o archivarla.</p></>}
      {tab === 'movements' && <MovementsSection accounts={accounts} categories={categories} transactions={transactions} startDay={periodStartDay} onReload={reload} onToast={(transactionId, message, action) => onToast({ id: transactionId, transactionId, message, action })} />}
      {tab === 'budget' && <BudgetSection budgets={budgets} categories={categories} transactions={transactions} today={localDate()} startDay={periodStartDay} onStartDayChange={onPeriodStartDayChange} onReload={reload} onNotice={(message) => onToast({ id: crypto.randomUUID(), message })} />}
      <AccountSheet account={accountEditor} onClose={() => setAccountEditor(null)} onSaved={async () => { setAccountEditor(null); await reload() }} />
    </div>
  )
}

function AccountSheet({ account, onClose, onSaved }: { account: Account | null | 'new'; onClose: () => void; onSaved: () => Promise<void> }): JSX.Element {
  const isNew = account === 'new'
  const [form, setForm] = useState<AccountForm>({ name: '', kind: 'cash', openingBalance: '0' })
  const [error, setError] = useState('')

  useEffect(() => {
    if (!account) return
    setForm(account === 'new' ? { name: '', kind: 'cash', openingBalance: '0' } : { name: account.name, kind: account.kind, openingBalance: String(account.openingBalanceCents / 100) })
    setError('')
  }, [account])

  async function save(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    const openingBalanceCents = parseSignedAmountCents(form.openingBalance)
    if (!form.name.trim()) { setError('Escribe un nombre para la cuenta.'); return }
    if (openingBalanceCents === null) { setError('Escribe un saldo inicial válido.'); return }
    const now = new Date().toISOString()
    if (isNew) await db.accounts.add(withSyncFields({ name: form.name.trim(), kind: form.kind, openingBalanceCents, archived: false }))
    else if (account) await db.accounts.update(account.id, { name: form.name.trim(), kind: form.kind, openingBalanceCents, updatedAt: now, synced: false })
    await onSaved()
  }

  async function archive(): Promise<void> {
    if (!account || account === 'new') return
    // Archivar no se puede deshacer desde la interfaz: pedir confirmación como el descarte del borrador.
    if (!window.confirm('¿Archivar esta cuenta? Dejará de aparecer en la lista.')) return
    await db.accounts.update(account.id, { archived: true, updatedAt: new Date().toISOString(), synced: false })
    await onSaved()
  }

  return <Sheet open={account !== null} title={isNew ? 'Nueva cuenta' : 'Editar cuenta'} onClose={onClose}><form className="quick-entry" onSubmit={(event) => void save(event)}><Input autoFocus label="Nombre" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /><label className="field"><span>Tipo</span><select className="input" value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value as AccountKind })}>{(['cash', 'bank', 'savings', 'card'] as const).map((kind) => <option key={kind} value={kind}>{accountKindLabel(kind)}</option>)}</select></label><AmountInput label="Saldo inicial" value={form.openingBalance} onChange={(event) => setForm({ ...form, openingBalance: event.target.value })} inputMode="decimal" />{error && <p className="field__error" role="alert">{error}</p>}<div className="quick-entry__actions"><Button type="submit">{isNew ? 'Crear cuenta' : 'Guardar cambios'}</Button>{!isNew && <Button type="button" variant="ghost" className="archive-button" onClick={() => void archive()}>Archivar cuenta</Button>}</div></form></Sheet>
}
