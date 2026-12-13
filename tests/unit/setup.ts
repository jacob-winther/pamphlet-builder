import 'fake-indexeddb/auto'
import { afterEach, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

/** Node ≥ 25 exposes an incomplete global localStorage; use a predictable in-memory one. */
class MemoryStorage implements Storage {
  private m = new Map<string, string>()
  get length() {
    return this.m.size
  }
  clear() {
    this.m.clear()
  }
  getItem(k: string) {
    return this.m.has(k) ? this.m.get(k)! : null
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null
  }
  removeItem(k: string) {
    this.m.delete(k)
  }
  setItem(k: string, v: string) {
    this.m.set(k, String(v))
  }
}
Object.defineProperty(globalThis, 'localStorage', { value: new MemoryStorage(), configurable: true, writable: true })

beforeEach(() => {
  setActivePinia(createPinia())
  localStorage.clear()
})

afterEach(async () => {
  const { clear, createStore } = await import('idb-keyval')
  await clear(createStore('pamphlet-builder', 'documents'))
})
