import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { Input } from '../../components/ui/Input'
import { Sheet } from '../../components/ui/Sheet'
import { Tabs } from '../../components/ui/Tabs'
import { db, withSyncFields } from '../../db/database'
import type { Category } from '../../db/types'
import { activeCategories, archivedCategories, findCategoryNameConflict, nextCategorySortOrder } from '../../lib/categories'
import { PRESTADO_CATEGORY_ID } from '../../lib/debts'

type CategoryKind = Category['kind']

const categoryTabs = [{ id: 'expense', label: 'Gastos' }, { id: 'income', label: 'Ingresos' }]

function categoryKindLabel(kind: CategoryKind): string {
  return kind === 'expense' ? 'Gasto' : 'Ingreso'
}

export function CategoriesPage({ onBack, onChanged }: { onBack: () => void; onChanged: () => void }): JSX.Element {
  const [categories, setCategories] = useState<Category[]>([])
  const [kind, setKind] = useState<CategoryKind>('expense')
  const [editor, setEditor] = useState<Category | 'new' | null>(null)

  const reload = useCallback(async () => {
    setCategories(await db.categories.toArray())
  }, [])

  useEffect(() => { void reload() }, [reload])

  const visible = useMemo(() => activeCategories(categories, kind), [categories, kind])
  const archived = useMemo(() => archivedCategories(categories, kind), [categories, kind])

  async function afterChange(): Promise<void> {
    setEditor(null)
    await reload()
    onChanged()
  }

  async function restore(category: Category): Promise<void> {
    await db.categories.update(category.id, { deletedAt: undefined, updatedAt: new Date().toISOString(), synced: false })
    await reload()
    onChanged()
  }

  return <div className="page categories-page">
    <button type="button" className="back-link" onClick={onBack}><ArrowLeft size={18} aria-hidden="true" />Volver a Más</button>
    <h1 className="page__title">Categorías.</h1>
    <p className="page__intro">Crea, edita o archiva las categorías que usas al registrar movimientos.</p>
    <Tabs tabs={categoryTabs} value={kind} onChange={(next) => setKind(next === 'income' ? 'income' : 'expense')} />
    <Card className="categories-card">
      <div className="finance-section-header"><div><h2>{kind === 'expense' ? 'Gastos' : 'Ingresos'}</h2><p>Sin nombres repetidos dentro del mismo tipo.</p></div><div className="finance-section-header__actions"><Button onClick={() => setEditor('new')}>Nueva categoría</Button></div></div>
      {visible.length === 0
        ? <EmptyState title={`Aún no hay categorías de ${kind === 'expense' ? 'gasto' : 'ingreso'}.`} description="Crea la primera para usarla al registrar un movimiento." />
        : <div className="category-list">{visible.map((category) => <button type="button" className="category-row" key={category.id} onClick={() => setEditor(category)} aria-label={`Editar ${category.name}`}><span><strong>{category.name}</strong><small>{categoryKindLabel(category.kind)}</small></span><span className="category-row__edit">Editar</span></button>)}</div>}
      {archived.length > 0 && <details className="category-archive"><summary>Archivadas ({archived.length})</summary><div className="category-list">{archived.map((category) => <div className="category-row category-row--archived" key={category.id}><span><strong>{category.name}</strong><small>Archivada · {categoryKindLabel(category.kind)}</small></span><Button variant="ghost" onClick={() => void restore(category)}>Restaurar</Button></div>)}</div></details>}
    </Card>
    <p className="finance-page__hint">Al archivar una categoría deja de aparecer al registrar, pero sus movimientos conservan el nombre.</p>
    <CategorySheet category={editor} categories={categories} defaultKind={kind} onClose={() => setEditor(null)} onSaved={afterChange} />
  </div>
}

function CategorySheet({ category, categories, defaultKind, onClose, onSaved }: {
  category: Category | 'new' | null
  categories: Category[]
  defaultKind: CategoryKind
  onClose: () => void
  onSaved: () => Promise<void>
}): JSX.Element {
  const isNew = category === 'new'
  const editing = category !== null && category !== 'new' ? category : null
  const isSystemCategory = editing?.id === PRESTADO_CATEGORY_ID
  const kind = editing?.kind ?? defaultKind
  const [name, setName] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!category) return
    setName(category === 'new' ? '' : category.name)
    setError('')
  }, [category])

  async function save(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    const trimmed = name.trim().replace(/\s+/g, ' ')
    if (!trimmed) { setError('Escribe un nombre para la categoría.'); return }
    if (findCategoryNameConflict(categories, kind, trimmed, editing?.id)) {
      setError(`Ya existe una categoría de ${categoryKindLabel(kind).toLowerCase()} con ese nombre.`)
      return
    }
    if (isNew) {
      await db.categories.add(withSyncFields({ name: trimmed, kind, sortOrder: nextCategorySortOrder(categories, kind) }))
    } else if (editing) {
      await db.categories.update(editing.id, { name: trimmed, updatedAt: new Date().toISOString(), synced: false })
    }
    await onSaved()
  }

  async function archive(): Promise<void> {
    if (!editing) return
    if (!window.confirm('¿Archivar esta categoría? Dejará de aparecer al registrar movimientos; el historial conserva su nombre.')) return
    await db.categories.update(editing.id, { deletedAt: new Date().toISOString(), updatedAt: new Date().toISOString(), synced: false })
    await onSaved()
  }

  return <Sheet open={category !== null} title={isNew ? 'Nueva categoría' : 'Editar categoría'} onClose={onClose}>
    <form className="quick-entry" onSubmit={(event) => void save(event)}>
      <p className="category-sheet__kind">Categoría de {categoryKindLabel(kind).toLowerCase()}</p>
      <Input autoFocus label="Nombre" value={name} onChange={(event) => setName(event.target.value)} />
      {error && <p className="field__error" role="alert">{error}</p>}
      <div className="quick-entry__actions"><Button type="submit">{isNew ? 'Crear categoría' : 'Guardar cambios'}</Button>{editing && !isSystemCategory && <Button type="button" variant="ghost" className="archive-button" onClick={() => void archive()}>Archivar categoría</Button>}</div>
      {isSystemCategory && <p className="finance-page__hint">Es la categoría del sistema para préstamos: puedes renombrarla, pero no archivarla.</p>}
    </form>
  </Sheet>
}
