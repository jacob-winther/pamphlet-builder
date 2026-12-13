import { createI18n } from 'vue-i18n'
import en from './en'
import da from './da'

export const i18n = createI18n({
  legacy: false,
  locale: 'en',
  fallbackLocale: 'en',
  messages: { en, da },
  datetimeFormats: {
    en: { short: { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' } },
    da: { short: { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' } },
  },
})

/** Translate outside components (stores). */
export const t = (key: string, params?: Record<string, unknown>) => i18n.global.t(key, params ?? {})
