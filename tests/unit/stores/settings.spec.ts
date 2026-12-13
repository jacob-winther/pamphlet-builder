import { describe, expect, test } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { detectLocale, useSettingsStore } from '@/stores/settings'

describe('REQ-I18N-02 browser language detection (ECP 2.12)', () => {
  test.each([
    [['da'], 'da'],
    [['da-DK', 'en'], 'da'],
    [['en-GB'], 'en'],
    [['de'], 'en'],
    [['nb'], 'en'],
    [[], 'en'],
    [undefined, 'en'],
  ])('%j → %s', (langs, out) => expect(detectLocale(langs as string[] | undefined)).toBe(out))
})

describe('REQ-I18N-03 language choice persists', () => {
  test('setLocale survives a new store (reload)', () => {
    useSettingsStore().setLocale('da')
    setActivePinia(createPinia())
    expect(useSettingsStore().locale).toBe('da')
  })
  test('saved setting overrides the browser language', () => {
    localStorage.setItem('pamphlet-builder:settings', JSON.stringify({ locale: 'da' }))
    expect(useSettingsStore().locale).toBe('da')
  })
  test('corrupt settings fall back to detection', () => {
    localStorage.setItem('pamphlet-builder:settings', '{oops')
    expect(['en', 'da']).toContain(useSettingsStore().locale)
  })
})
