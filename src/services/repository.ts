import { createStore, del, entries, set, type UseStore } from 'idb-keyval'
import type { CustomTemplate, Pamphlet } from '@/domain/types'

/** IndexedDB persistence (REQ-PER-01). All values are plain JSON-compatible objects. */
let store: UseStore | null = null
const db = () => (store ??= createStore('pamphlet-builder', 'documents'))

const PAMPHLET = 'pamphlet:'
const TEMPLATE = 'template:'

const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

async function listByPrefix<T>(prefix: string): Promise<T[]> {
  const all = await entries<string, T>(db())
  return all.filter(([k]) => typeof k === 'string' && k.startsWith(prefix)).map(([, v]) => v)
}

export const repository = {
  listPamphlets: () => listByPrefix<Pamphlet>(PAMPHLET),
  savePamphlet: (p: Pamphlet) => set(PAMPHLET + p.id, plain(p), db()),
  deletePamphlet: (id: string) => del(PAMPHLET + id, db()),
  listTemplates: () => listByPrefix<CustomTemplate>(TEMPLATE),
  saveTemplate: (t: CustomTemplate) => set(TEMPLATE + t.id, plain(t), db()),
  deleteTemplate: (id: string) => del(TEMPLATE + id, db()),
}

export type Repository = typeof repository

const SETTINGS_KEY = 'pamphlet-builder:settings'

export const settingsStorage = {
  load(): Record<string, unknown> {
    try {
      return JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as Record<string, unknown>
    } catch {
      return {}
    }
  },
  save(v: Record<string, unknown>) {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(v))
    } catch {
      /* settings are best-effort */
    }
  },
}
