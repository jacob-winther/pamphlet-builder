import { defineStore } from 'pinia'

export type NotificationKind = 'info' | 'success' | 'error'

export interface Notification {
  id: number
  kind: NotificationKind
  key: string
  params?: Record<string, string | number>
}

let seq = 0

export const useNotificationsStore = defineStore('notifications', {
  state: () => ({ items: [] as Notification[] }),
  actions: {
    push(kind: NotificationKind, key: string, params?: Record<string, string | number>, timeoutMs = 5000) {
      const id = ++seq
      this.items.push({ id, kind, key, params })
      if (timeoutMs > 0) setTimeout(() => this.dismiss(id), timeoutMs)
      return id
    },
    success(key: string, params?: Record<string, string | number>) {
      return this.push('success', key, params)
    },
    error(key: string, params?: Record<string, string | number>) {
      return this.push('error', key, params, 8000)
    },
    dismiss(id: number) {
      this.items = this.items.filter((n) => n.id !== id)
    },
  },
})
