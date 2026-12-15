import { useEffect, useMemo, useState } from 'react'
import { BottomNav, type AppRoute, SideNav } from './components/ui/Navigation'
import { Button } from './components/ui/Button'
import { Card } from './components/ui/Card'
import { Chip } from './components/ui/Chip'
import { db } from './db/database'
import type { Account, Budget, Category, EntryType, PomodoroSession, Task, Transaction } from './db/types'
import { CategoriesPage } from './features/finance/CategoriesPage'
import { SummarySection } from './features/finance/SummarySection'
import { CurrentTaskCard } from './features/tasks/CurrentTaskCard'
import { resolveTone, type TonePreference } from './lib/tone'
import { FinancePage } from './features/finance/FinancePage'
import { QuickEntrySheet } from './features/finance/QuickEntrySheet'
import { Toast } from './components/ui/Toast'
import { TasksPage } from './features/tasks/TasksPage'
import { getCurrentTask } from './lib/tasks'
import type { ToastNotice } from './lib/toast'

const preferenceKey = 'dashboard-tone-preference'
const financePeriodStartDayKey = 'dashboard-finance-period-start-day'
const toneOptions: { value: TonePreference; label: string }[] = [
  { value: 'auto', label: 'Automático' }, { value: 'morning', label: 'Mañana' }, { value: 'day', label: 'Tarde' }, { value: 'dusk', label: 'Atardecer' }, { value: 'night', label: 'Noche' },
]

function readPreference(): TonePreference {
  const stored = localStorage.getItem(preferenceKey)
  return toneOptions.some((option) => option.value === stored) ? stored as TonePreference : 'auto'
}

function readFinancePeriodStartDay(): number {
  const value = Number(localStorage.getItem(financePeriodStartDayKey))
  return Number.isInteger(value) && value >= 1 && value <= 31 ? value : 1
}

function localDate(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function HomePage({ onFinance, onQuickEntry, onGoToTodo, periodStartDay, refreshKey }: { onFinance: () => void; onQuickEntry: () => void; onGoToTodo: () => void; periodStartDay: number; refreshKey: number }) {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [budgets, setBudgets] = useState<Budget[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [sessions, setSessions] = useState<PomodoroSession[]>([])

  useEffect(() => {
    void Promise.all([
      db.accounts.toArray(),
      db.budgets.toArray(),
      db.categories.toArray(),
      db.transactions.toArray(),
      db.tasks.toArray(),
      db.pomodoroSessions.toArray(),
    ]).then(([nextAccounts, nextBudgets, nextCategories, nextTransactions, nextTasks, nextSessions]) => {
      setAccounts(nextAccounts)
      setBudgets(nextBudgets)
      setCategories(nextCategories)
      setTransactions(nextTransactions)
      setTasks(nextTasks)
      setSessions(nextSessions)
    })
  }, [refreshKey])

  const currentTask = getCurrentTask(tasks)
  const today = localDate()

  return (
    <div className="page page--home">
      <h1 className="page__title">Tu día, claro.</h1>
      <CurrentTaskCard
        currentTask={currentTask}
        sessions={sessions}
        today={today}
        onGoToTodo={onGoToTodo}
      />
      <SummarySection accounts={accounts} budgets={budgets} categories={categories} transactions={transactions} today={localDate()} startDay={periodStartDay} onQuickEntry={onQuickEntry} onFinance={onFinance} />
    </div>
  )
}

function MorePage({ preference, setPreference, onOpenCategories }: { preference: TonePreference; setPreference: (preference: TonePreference) => void; onOpenCategories: () => void }) {
  return <div className="page"><h1 className="page__title">Más.</h1><p className="page__intro">Ajustes para que el espacio se sienta tuyo.</p><Card className="more-card"><h2>Color por hora</h2><p className="page__intro">El acento cambia con la hora local sin alterar el fondo.</p><div className="tone-options">{toneOptions.map((option) => <Chip key={option.value} selected={preference === option.value} onClick={() => setPreference(option.value)}>{option.label}</Chip>)}</div></Card><Card className="more-card"><h2>Categorías</h2><p className="page__intro">Crea, edita o archiva las categorías de gasto e ingreso.</p><Button variant="secondary" onClick={onOpenCategories}>Abrir categorías</Button></Card></div>
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>('home')
  const [preference, setPreference] = useState<TonePreference>(readPreference)
  const [quickOpen, setQuickOpen] = useState(false)
  /** Tipo con el que se abre el registro rápido (Finanzas → Cuentas usa Transferencia). */
  const [quickInitialType, setQuickInitialType] = useState<EntryType>('expense')
  /** Sube tras guardar un movimiento: recarga Inicio/Finanzas y los datos del formulario sin remontar pantallas. */
  const [refreshKey, setRefreshKey] = useState(0)
  const [quickAccounts, setQuickAccounts] = useState<Account[]>([])
  const [quickCategories, setQuickCategories] = useState<Category[]>([])
  const [quickTransactions, setQuickTransactions] = useState<Transaction[]>([])
  const [toast, setToast] = useState<ToastNotice | null>(null)
  const [periodStartDay, setPeriodStartDay] = useState(readFinancePeriodStartDay)

  useEffect(() => {
    void Promise.all([db.accounts.toArray(), db.categories.toArray(), db.transactions.toArray()]).then(([nextAccounts, nextCategories, nextTransactions]) => {
      setQuickAccounts(nextAccounts)
      setQuickCategories(nextCategories)
      setQuickTransactions(nextTransactions)
    })
  }, [refreshKey])

  const activeQuickAccounts = useMemo(() => quickAccounts.filter((account) => account.deletedAt === undefined && !account.archived).sort((left, right) => left.name.localeCompare(right.name)), [quickAccounts])

  useEffect(() => {
    const applyTone = () => { document.documentElement.dataset.tone = resolveTone(preference) }
    const onVisible = () => { if (document.visibilityState === 'visible') applyTone() }
    applyTone()
    document.addEventListener('visibilitychange', onVisible)
    const interval = window.setInterval(applyTone, 60_000)
    return () => { document.removeEventListener('visibilitychange', onVisible); window.clearInterval(interval) }
  }, [preference])

  const updatePreference = (next: TonePreference) => { localStorage.setItem(preferenceKey, next); setPreference(next) }
  const updatePeriodStartDay = (day: number) => { localStorage.setItem(financePeriodStartDayKey, String(day)); setPeriodStartDay(day) }
  const openQuickEntry = (initialType: EntryType = 'expense') => {
    // Los onClick que pasan el evento (tipados como `() => void`) no deben corromper el tipo inicial.
    setQuickInitialType(initialType === 'transfer' || initialType === 'income' ? initialType : 'expense')
    setQuickOpen(true)
  }
  const handleQuickSaved = async (transactionId: string, message: string): Promise<void> => {
    setToast({ id: transactionId, transactionId, message, action: 'delete' })
    setRefreshKey((current) => current + 1)
  }
  const undoToast = async (): Promise<void> => {
    if (!toast?.transactionId || !toast.action) return
    const now = new Date().toISOString()
    if (toast.action === 'delete' || toast.action === 'restore') {
      await db.transactions.update(toast.transactionId, { deletedAt: toast.action === 'delete' ? now : undefined, updatedAt: now, synced: false })
    } else {
      await db.transactions.update(toast.transactionId, { writtenOffAt: toast.action === 'writeOff' ? now : undefined, updatedAt: now, synced: false })
    }
    setToast(null)
    setRefreshKey((current) => current + 1)
  }

  const page =
    route === 'home' ? <HomePage onFinance={() => setRoute('finance')} onQuickEntry={openQuickEntry} onGoToTodo={() => setRoute('todo')} periodStartDay={periodStartDay} refreshKey={refreshKey} /> :
    route === 'finance' ? <FinancePage onQuickEntry={openQuickEntry} refreshKey={refreshKey} periodStartDay={periodStartDay} onPeriodStartDayChange={updatePeriodStartDay} onToast={(nextToast) => setToast(nextToast)} /> :
    route === 'todo' ? <TasksPage /> :
    route === 'categories' ? <CategoriesPage onBack={() => setRoute('more')} onChanged={() => setRefreshKey((current) => current + 1)} /> :
    <MorePage preference={preference} setPreference={updatePreference} onOpenCategories={() => setRoute('categories')} />

  const navRoute: AppRoute = route === 'categories' ? 'more' : route
  const logoSrc = `${import.meta.env.BASE_URL}logo-white.svg`

  return <div className="app-shell"><aside className="side-rail"><div className="brand"><img src={logoSrc} alt="" aria-hidden="true" className="brand__logo" width={30} height={30} />Ángel</div><SideNav route={navRoute} onNavigate={setRoute} /></aside><main className="main"><div className="mobile-brand brand"><img src={logoSrc} alt="" aria-hidden="true" className="brand__logo" width={30} height={30} />Ángel</div>{page}</main><QuickEntrySheet open={quickOpen} initialType={quickInitialType} accounts={activeQuickAccounts} categories={quickCategories} transactions={quickTransactions} onClose={() => setQuickOpen(false)} onSaved={handleQuickSaved} />{toast && <Toast key={toast.id} message={toast.message} actionLabel={toast.action ? 'Deshacer' : undefined} onAction={toast.action ? () => void undoToast() : undefined} onDismiss={() => setToast(null)} />}{(route === 'home' || route === 'finance') && <button type="button" className="fab" aria-label="Agregar gasto" onClick={() => openQuickEntry()}><svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><path d="M11 3.5v15M3.5 11h15" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" /></svg></button>}<BottomNav route={navRoute} onNavigate={setRoute} /></div>
}
