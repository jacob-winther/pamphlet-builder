import { defineStore } from 'pinia'
import { settingsStorage } from '@/services/repository'
import type { Locale } from '@/domain/types'

/** REQ-I18N-02: browser language decides the first-visit locale. */
export function detectLocale(languages: readonly string[] | undefined): Locale {
  const first = languages?.[0]?.toLowerCase() ?? ''
  return first.startsWith('da') ? 'da' : 'en'
}

export const useSettingsStore = defineStore('settings', {
  state: () => {
    const saved = settingsStorage.load()
    const locale: Locale =
      saved.locale === 'da' || saved.locale === 'en'
        ? saved.locale
        : detectLocale(typeof navigator !== 'undefined' ? navigator.languages : undefined)
    return { locale }
  },
  actions: {
    /** REQ-I18N-03 */
    setLocale(locale: Locale) {
      this.locale = locale
      settingsStorage.save({ ...settingsStorage.load(), locale })
    },
  },
})
