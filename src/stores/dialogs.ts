import { defineStore } from 'pinia'

export interface ConfirmRequest {
  key: string
  params?: Record<string, string | number>
  danger?: boolean
}

/**
 * Promise-based confirmation dialog state. Stores ask; the ConfirmDialog component (via App)
 * renders and answers. Keeps components free of logic (REQ-ARC-02).
 */
export const useDialogsStore = defineStore('dialogs', {
  state: () => ({
    confirm: null as (ConfirmRequest & { resolve: (ok: boolean) => void }) | null,
  }),
  actions: {
    ask(req: ConfirmRequest): Promise<boolean> {
      this.confirm?.resolve(false)
      return new Promise((resolve) => {
        this.confirm = { ...req, resolve }
      })
    },
    answer(ok: boolean) {
      const c = this.confirm
      this.confirm = null
      c?.resolve(ok)
    },
  },
})
