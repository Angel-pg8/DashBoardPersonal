import type { PersonalDashboardDatabase } from './database'
import type { Account, Category } from './types'
import { PRESTADO_CATEGORY_ID } from '../lib/debts'

/**
 * IDs fijos de los datos iniciales.
 * Al sincronizar, el mismo registro debe tener el mismo ID en todos los dispositivos.
 * Son UUID válidos para que Supabase también los acepte en la fase 3.
 */
export type DefaultCategorySeed = { id: string; name: string; kind: Category['kind']; sortOrder: number }

export const DEFAULT_CATEGORY_SEEDS: readonly DefaultCategorySeed[] = [
  { id: 'd0c00000-0000-4000-8000-000000000001', name: 'Comida', kind: 'expense', sortOrder: 0 },
  { id: 'd0c00000-0000-4000-8000-000000000002', name: 'Transporte', kind: 'expense', sortOrder: 1 },
  { id: 'd0c00000-0000-4000-8000-000000000003', name: 'Hogar', kind: 'expense', sortOrder: 2 },
  { id: 'd0c00000-0000-4000-8000-000000000004', name: 'Salud', kind: 'expense', sortOrder: 3 },
  { id: 'd0c00000-0000-4000-8000-000000000005', name: 'Ocio', kind: 'expense', sortOrder: 4 },
  { id: 'd0c00000-0000-4000-8000-000000000006', name: 'Otros gastos', kind: 'expense', sortOrder: 5 },
  { id: PRESTADO_CATEGORY_ID, name: 'Prestado', kind: 'expense', sortOrder: 6 },
  { id: 'd0c00000-0000-4000-8000-000000000101', name: 'Salario', kind: 'income', sortOrder: 0 },
  { id: 'd0c00000-0000-4000-8000-000000000102', name: 'Otros ingresos', kind: 'income', sortOrder: 1 },
]

export type DefaultAccountSeed = { id: string; name: string; kind: Account['kind'] }

export const DEFAULT_ACCOUNT_SEEDS: readonly DefaultAccountSeed[] = [
  { id: 'd0a00000-0000-4000-8000-000000000001', name: 'Efectivo', kind: 'cash' },
  { id: 'd0a00000-0000-4000-8000-000000000002', name: 'Banco', kind: 'bank' },
  { id: 'd0a00000-0000-4000-8000-000000000003', name: 'Ahorro', kind: 'savings' },
]

export async function seedDefaultCategories(database: PersonalDashboardDatabase): Promise<void> {
  await database.transaction('rw', database.categories, async () => {
    for (const item of DEFAULT_CATEGORY_SEEDS) {
      // Buscar por ID fijo primero: si el registro se renombró, sigue siendo el mismo.
      const existingById = await database.categories.get(item.id)
      if (existingById) continue
      const existingByName = await database.categories.where('[kind+name]').equals([item.kind, item.name]).first()
      if (existingByName) continue
      const now = new Date().toISOString()
      await database.categories.add({
        ...item,
        createdAt: now,
        updatedAt: now,
        synced: false,
      })
    }
  })
}

export async function seedDefaultAccounts(database: PersonalDashboardDatabase): Promise<void> {
  await database.transaction('rw', database.accounts, async () => {
    for (const item of DEFAULT_ACCOUNT_SEEDS) {
      // Buscar por ID fijo primero: si la cuenta se renombró, sigue siendo la misma.
      const existingById = await database.accounts.get(item.id)
      if (existingById) continue
      const existingByName = await database.accounts.where('name').equals(item.name).first()
      if (existingByName) continue
      const now = new Date().toISOString()
      await database.accounts.add({
        ...item,
        openingBalanceCents: 0,
        archived: false,
        createdAt: now,
        updatedAt: now,
        synced: false,
      })
    }
  })
}
