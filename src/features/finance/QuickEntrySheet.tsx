import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { Chip } from '../../components/ui/Chip'
import { AmountInput, Input } from '../../components/ui/Input'
import { Sheet, type SheetHandle } from '../../components/ui/Sheet'
import { db, withSyncFields } from '../../db/database'
import type { Account, Category, Transaction } from '../../db/types'
import { categoriesByUsage } from '../../lib/budget'
import { parseAmountCents } from '../../lib/money'

type EntryType = Transaction['type']
type DateChoice = 'today' | 'yesterday' | 'other'

function localDate(date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function priorDay(): string {
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  return localDate(yesterday)
}

export function QuickEntrySheet({ open, initialType, accounts, categories, transactions, onClose, onSaved }: { open: boolean; initialType: Transaction['type']; accounts: Account[]; categories: Category[]; transactions: Transaction[]; onClose: () => void; onSaved: (transactionId: string, message: string, keepOpen: boolean) => Promise<void> }): JSX.Element {
  const [type, setType] = useState<EntryType>('expense')
  const [amount, setAmount] = useState('')
  const [accountId, setAccountId] = useState('')
  const [transferAccountId, setTransferAccountId] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [dateChoice, setDateChoice] = useState<DateChoice>('today')
  const [otherDate, setOtherDate] = useState(localDate())
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const amountRef = useRef<HTMLInputElement>(null)
  const sheetContentRef = useRef<HTMLElement | null>(null)
  const sheetRef = useRef<SheetHandle>(null)
  const saveInProgressRef = useRef(false)
  const activeCategories = useMemo(() => type === 'transfer' ? [] : categoriesByUsage(categories, transactions, type), [categories, transactions, type])

  useEffect(() => {
    if (!open) return
    saveInProgressRef.current = false
    setAccountId((current) => current || accounts[0]?.id || '')
  }, [accounts, open])

  /** Respeta el tipo pedido al abrir (p. ej. "Transferir" desde Cuentas) sin pisar el tipo mientras se usa el sheet. */
  useEffect(() => {
    if (open) setType(initialType)
  }, [initialType, open])

  useEffect(() => { setCategoryId(activeCategories[0]?.id ?? '') }, [activeCategories])

  /** Evita perder un borrador por un toque accidental en la muesca o el fondo. */
  function requestClose(): boolean {
    const hasDraft = amount.trim() !== '' || note.trim() !== ''
    if (!hasDraft) return true
    return window.confirm('Hay datos sin guardar. ¿Descartar el movimiento?')
  }

  /** Al cerrar de verdad, el borrador descartado no reaparece en la próxima apertura. */
  function handleClose(): void {
    setAmount('')
    setNote('')
    setError('')
    setType('expense')
    setDateChoice('today')
    setOtherDate(localDate())
    setTransferAccountId('')
    onClose()
  }

  function pickType(nextType: EntryType): void {
    setType(nextType)
    setError('')
  }

  function resolveDate(): string {
    return dateChoice === 'today' ? localDate() : dateChoice === 'yesterday' ? priorDay() : otherDate
  }

  async function save(keepOpen: boolean): Promise<void> {
    if (saveInProgressRef.current) return
    const amountCents = parseAmountCents(amount)
    if (!amountCents || amountCents <= 0) { setError('Escribe un monto mayor que cero.'); return }
    if (!accountId) { setError('Elige una cuenta para guardar el movimiento.'); return }
    if (type !== 'transfer' && !categoryId) { setError('Elige una categoría.'); return }
    if (type === 'transfer' && (!transferAccountId || transferAccountId === accountId)) { setError('Elige una cuenta distinta para recibir la transferencia.'); return }
    saveInProgressRef.current = true
    setAmount('')
    setNote('')
    setError('')
    if (keepOpen) {
      // Dentro del gesto del usuario: focus con teclado numérico y scroll arriba, conservando cuenta y fecha.
      amountRef.current?.focus()
      if (sheetContentRef.current) sheetContentRef.current.scrollTop = 0
    }
    const record = withSyncFields({ type, amountCents, accountId, transferAccountId: type === 'transfer' ? transferAccountId : undefined, categoryId: type === 'transfer' ? undefined : categoryId, note: note.trim() || undefined, date: resolveDate() })
    try {
      await db.transactions.add(record)
      const label = type === 'expense' ? 'Gasto guardado.' : type === 'income' ? 'Ingreso guardado.' : 'Transferencia guardada.'
      await onSaved(record.id, label, keepOpen)
    } catch (caught) {
      saveInProgressRef.current = false
      throw caught
    }
    if (keepOpen) {
      saveInProgressRef.current = false
    } else {
      // Mismo cierre animado que la × o el fondo, sobre la pantalla actual.
      sheetRef.current?.close()
    }
  }

  const saveLabel = type === 'expense' ? 'Guardar gasto' : type === 'income' ? 'Guardar ingreso' : 'Guardar transferencia'
  return <Sheet ref={sheetRef} open={open} title="Registrar movimiento" onClose={handleClose} onBeforeClose={requestClose} contentRef={sheetContentRef}><form className="quick-entry" onSubmit={(event) => { event.preventDefault(); void save(false) }}><AmountInput autoFocus ref={amountRef} label="Monto" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00" inputMode="decimal" aria-describedby={error ? 'entry-error' : undefined} /><div className="quick-entry__group"><span className="field-label">Tipo</span><div className="chip-row">{([{ value: 'expense', label: 'Gasto' }, { value: 'income', label: 'Ingreso' }, { value: 'transfer', label: 'Transferencia' }] as const).map((option) => <Chip key={option.value} selected={type === option.value} onClick={() => pickType(option.value)}>{option.label}</Chip>)}</div></div>{type !== 'transfer' && <div className="quick-entry__group"><span className="field-label">Categoría</span><div className="chip-row">{activeCategories.map((category) => <Chip key={category.id} selected={categoryId === category.id} onClick={() => setCategoryId(category.id)}>{category.name}</Chip>)}</div></div>}<label className="field"><span>Cuenta</span><select className="input" value={accountId} onChange={(event) => setAccountId(event.target.value)}>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>{type === 'transfer' && <label className="field"><span>Va a</span><select className="input" value={transferAccountId} onChange={(event) => setTransferAccountId(event.target.value)}><option value="">Elige una cuenta</option>{accounts.filter((account) => account.id !== accountId).map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>}<div className="quick-entry__group"><span className="field-label">Fecha</span><div className="chip-row"><Chip selected={dateChoice === 'today'} onClick={() => setDateChoice('today')}>Hoy</Chip><Chip selected={dateChoice === 'yesterday'} onClick={() => setDateChoice('yesterday')}>Ayer</Chip><Chip selected={dateChoice === 'other'} onClick={() => setDateChoice('other')}>Otra</Chip></div></div>{dateChoice === 'other' && <Input label="Fecha del movimiento" type="date" value={otherDate} onChange={(event) => setOtherDate(event.target.value)} />}<Input label="Nota (opcional)" value={note} onChange={(event) => setNote(event.target.value)} />{error && <p id="entry-error" className="field__error" role="alert">{error}</p>}<div className="quick-entry__actions"><Button type="submit" disabled={accounts.length === 0}>{saveLabel}</Button><Button type="button" variant="secondary" disabled={accounts.length === 0} onClick={() => void save(true)}>Guardar y añadir otro</Button></div></form></Sheet>
}
