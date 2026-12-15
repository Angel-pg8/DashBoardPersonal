import { describe, expect, it } from 'vitest'
import type { Category } from '../db/types'
import { activeCategories, archivedCategories, findCategoryNameConflict, nextCategorySortOrder, normalizeCategoryName } from './categories'

const categories: Category[] = [
  { id: 'food', name: 'Comida', kind: 'expense', sortOrder: 0, createdAt: '', updatedAt: '', synced: false },
  { id: 'transport', name: 'Transporte', kind: 'expense', sortOrder: 1, createdAt: '', updatedAt: '', synced: false },
  { id: 'old', name: 'Mascotas', kind: 'expense', sortOrder: 2, createdAt: '', updatedAt: '', deletedAt: '2026-12-01T00:00:00.000Z', synced: false },
  { id: 'salary', name: 'Salario', kind: 'income', sortOrder: 0, createdAt: '', updatedAt: '', synced: false },
]

describe('category helpers', () => {
  it('normalizes spaces and case for comparisons', () => {
    expect(normalizeCategoryName('  Otros   gastos ')).toBe('otros gastos')
    expect(normalizeCategoryName('COMIDA')).toBe('comida')
  })

  it('finds duplicate names only within the same kind', () => {
    expect(findCategoryNameConflict(categories, 'expense', '  comida ')?.id).toBe('food')
    expect(findCategoryNameConflict(categories, 'income', 'Comida')).toBeUndefined()
    expect(findCategoryNameConflict(categories, 'expense', 'Comida', 'food')).toBeUndefined()
  })

  it('also treats archived categories as name conflicts', () => {
    expect(findCategoryNameConflict(categories, 'expense', 'Mascotas')?.id).toBe('old')
  })

  it('keeps active and archived categories apart, ordered by their sort order', () => {
    expect(activeCategories(categories, 'expense').map((category) => category.id)).toEqual(['food', 'transport'])
    expect(archivedCategories(categories, 'expense').map((category) => category.id)).toEqual(['old'])
  })

  it('continues the sort order after every category of the same kind, including archived ones', () => {
    expect(nextCategorySortOrder(categories, 'expense')).toBe(3)
    expect(nextCategorySortOrder(categories, 'income')).toBe(1)
    expect(nextCategorySortOrder([], 'income')).toBe(0)
  })
})
