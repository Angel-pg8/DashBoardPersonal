import type { Transaction as DexieTransaction } from 'dexie'
import { DEFAULT_ACCOUNT_SEEDS, DEFAULT_CATEGORY_SEEDS } from './seed'
import type { Account, Budget, Category, Transaction } from './types'

/**
 * Migración v3 → v4.
 *
 * Antes los datos iniciales se creaban con `crypto.randomUUID()`, así que cada
 * dispositivo tenía IDs distintos para "Comida", "Efectivo", etc. y la fase 3
 * los duplicaría al sincronizar. Aquí se renombra cada registro inicial a su ID
 * fijo y se actualizan todas las referencias, sin borrar movimientos ni
 * presupuestos.
 */
export async function migrateFixedSeedIds(tx: DexieTransaction): Promise<void> {
  const categories = tx.table<Category, string>('categories')
  const accounts = tx.table<Account, string>('accounts')
  const transactions = tx.table<Transaction, string>('transactions')
  const budgets = tx.table<Budget, string>('budgets')
  const now = new Date().toISOString()

  for (const seed of DEFAULT_CATEGORY_SEEDS) {
    const seedRecords = await categories.where('[kind+name]').equals([seed.kind, seed.name]).toArray()
    for (const legacy of seedRecords.filter((category) => category.id !== seed.id)) {
      const target = await categories.get(seed.id)
      if (!target) {
        await categories.put({ ...legacy, id: seed.id, updatedAt: now, synced: false })
      }
      await transactions.where('categoryId').equals(legacy.id).modify({ categoryId: seed.id, updatedAt: now, synced: false })
      await budgets.where('categoryId').equals(legacy.id).modify({ categoryId: seed.id, updatedAt: now, synced: false })
      await categories.delete(legacy.id)
    }
  }

  for (const seed of DEFAULT_ACCOUNT_SEEDS) {
    const seedRecords = await accounts.where('name').equals(seed.name).toArray()
    for (const legacy of seedRecords.filter((account) => account.id !== seed.id)) {
      const target = await accounts.get(seed.id)
      if (!target) {
        await accounts.put({ ...legacy, id: seed.id, updatedAt: now, synced: false })
      }
      await transactions.where('accountId').equals(legacy.id).modify({ accountId: seed.id, updatedAt: now, synced: false })
      await transactions.where('transferAccountId').equals(legacy.id).modify({ transferAccountId: seed.id, updatedAt: now, synced: false })
      await accounts.delete(legacy.id)
    }
  }
}
