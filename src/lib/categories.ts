import type { Category } from '../db/types'

/** Compara nombres sin importar mayúsculas, acentos de teclado ni espacios repetidos. */
export function normalizeCategoryName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('es')
}

export function findCategoryNameConflict(
  categories: readonly Category[],
  kind: Category['kind'],
  name: string,
  excludeId?: string,
): Category | undefined {
  const normalized = normalizeCategoryName(name)
  if (!normalized) return undefined
  return categories.find((category) =>
    category.id !== excludeId &&
    category.kind === kind &&
    normalizeCategoryName(category.name) === normalized,
  )
}

export function activeCategories(categories: readonly Category[], kind: Category['kind']): Category[] {
  return categories
    .filter((category) => category.deletedAt === undefined && category.kind === kind)
    .sort((left, right) => left.sortOrder - right.sortOrder || left.name.localeCompare(right.name, 'es'))
}

export function archivedCategories(categories: readonly Category[], kind: Category['kind']): Category[] {
  return categories
    .filter((category) => category.deletedAt !== undefined && category.kind === kind)
    .sort((left, right) => left.name.localeCompare(right.name, 'es'))
}

/** El siguiente orden al final de su tipo; cuenta también las archivadas para no reutilizar posiciones. */
export function nextCategorySortOrder(categories: readonly Category[], kind: Category['kind']): number {
  return categories
    .filter((category) => category.kind === kind)
    .reduce((highest, category) => Math.max(highest, category.sortOrder), -1) + 1
}
