import { vi } from 'vitest'
import { useDialogsStore } from '@/stores/dialogs'

/** Answer the next confirmation dialog automatically. */
export function autoConfirm(answer: boolean) {
  return vi.spyOn(useDialogsStore(), 'ask').mockResolvedValue(answer)
}

export const file = (name: string, type: string, content: string | Uint8Array = 'x') =>
  new File([content as BlobPart], name, { type })

/** 1×1 transparent PNG. */
export const PNG_1PX = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='),
  (c) => c.charCodeAt(0),
)
