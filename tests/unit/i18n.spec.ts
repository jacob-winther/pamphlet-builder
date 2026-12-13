import { describe, expect, test } from 'vitest'
import en from '@/i18n/en'
import da from '@/i18n/da'
import { i18n } from '@/i18n'

const keys = (o: object, prefix = ''): string[] =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`]))

describe('REQ-I18N-01 English and Danish', () => {
  test('both languages have exactly the same keys', () => {
    expect(keys(da).sort()).toEqual(keys(en).sort())
  })
  test('no empty messages and no unescaped vue-i18n special characters (@ |)', () => {
    for (const [lang, msgs] of [['en', en], ['da', da]] as const) {
      const flat = keys(msgs).map((k) => k.split('.').reduce<any>((o, p) => o[p], msgs) as string)
      for (const m of flat) {
        expect(m.length, lang).toBeGreaterThan(0)
        expect(m, lang).not.toMatch(/[@|]/)
      }
    }
  })
  test('hyphenated fold keys resolve', () => {
    i18n.global.locale.value = 'da'
    expect(i18n.global.t('fold.trifold-letter')).toBe('Trefløjet (rulle)')
    i18n.global.locale.value = 'en'
    expect(i18n.global.t('fold.trifold-z')).toBe('Tri-fold (Z)')
  })
})
