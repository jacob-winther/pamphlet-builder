import { describe, expect, test } from 'vitest'
import { panelCount, panelSize, FOLD_TYPES } from '@/domain/paper'
import { BUILT_IN_TEMPLATES, instantiateBuiltIn, instantiateCustom, templateFromPamphlet } from '@/templates'
import { validateColor, validateQrData } from '@/domain/validation'
import { rotatedBounds } from '@/domain/geometry'

describe('REQ-TPL-01 built-in template coverage', () => {
  test('at least 17 templates with unique ids', () => {
    expect(BUILT_IN_TEMPLATES.length).toBeGreaterThanOrEqual(17)
    expect(new Set(BUILT_IN_TEMPLATES.map((t) => t.id)).size).toBe(BUILT_IN_TEMPLATES.length)
  })
  test.each(['business', 'events', 'restaurant', 'community', 'church'])('category %s has ≥ 3 templates', (c) =>
    expect(BUILT_IN_TEMPLATES.filter((t) => t.category === c).length).toBeGreaterThanOrEqual(3),
  )
  test.each(FOLD_TYPES)('fold type %s has ≥ 2 templates', (f) =>
    expect(BUILT_IN_TEMPLATES.filter((t) => t.foldType === f).length).toBeGreaterThanOrEqual(2),
  )
})

describe('REQ-TPL-02 every template builds correctly in A4 and A3, en and da', () => {
  for (const tpl of BUILT_IN_TEMPLATES) {
    for (const paperSize of ['A4', 'A3'] as const) {
      for (const locale of ['en', 'da'] as const) {
        test(`${tpl.id} ${paperSize} ${locale}`, () => {
          const p = instantiateBuiltIn(tpl, { name: 'T', paperSize, locale })
          expect(p.foldType).toBe(tpl.foldType)
          expect(p.panels).toHaveLength(panelCount(tpl.foldType, tpl.pageCount))
          p.panels.forEach((panel, i) => {
            const size = panelSize(paperSize, p.foldType, p.orientation, i)
            expect(validateColor(panel.background).valid).toBe(true)
            for (const el of panel.elements) {
              const b = rotatedBounds(el)
              const tol = 0.6
              expect(b.x, `${el.type} x`).toBeGreaterThanOrEqual(-tol)
              expect(b.y, `${el.type} y`).toBeGreaterThanOrEqual(-tol)
              expect(b.x + b.width, `${el.type} right`).toBeLessThanOrEqual(size.width + tol)
              expect(b.y + b.height, `${el.type} bottom`).toBeLessThanOrEqual(size.height + tol)
              expect(el.width).toBeGreaterThan(0)
              expect(el.height).toBeGreaterThan(0)
              if (el.type === 'qr') expect(validateQrData(el.data, el.errorCorrection).valid).toBe(true)
              if (el.type === 'text') expect(el.fontSize).toBeGreaterThanOrEqual(4)
            }
          })
        })
      }
    }
  }
})

describe('REQ-I18N-04 template text exists in both languages', () => {
  test.each(BUILT_IN_TEMPLATES.map((t) => [t.id, t] as const))('%s has the same text keys in en and da', (_, t) => {
    expect(Object.keys(t.text.da).sort()).toEqual(Object.keys(t.text.en).sort())
    expect(t.text.da.name).not.toBe('')
    expect(t.text.en.description).not.toBe('')
  })
  test('Danish placeholder text is used when created in Danish', () => {
    const tpl = BUILT_IN_TEMPLATES.find((t) => t.id === 'church-service-half')!
    const texts = (l: 'en' | 'da') =>
      instantiateBuiltIn(tpl, { name: 'x', paperSize: 'A4', locale: l }).panels.flatMap((p) =>
        p.elements.flatMap((e) => (e.type === 'text' ? [e.text] : [])),
      )
    expect(texts('da')).toContain('Vor Frue Kirke')
    expect(texts('en')).toContain('St. Mary’s Church')
  })
})

describe('REQ-TPL-08 custom templates scale between paper sizes', () => {
  test('A4 template used in A3 scales elements', () => {
    const p = instantiateBuiltIn(BUILT_IN_TEMPLATES[0], { name: 'x', paperSize: 'A4', locale: 'en' })
    const t = templateFromPamphlet(p, 'Mine')
    const a3 = instantiateCustom(t, { name: 'y', paperSize: 'A3' })
    const e4 = p.panels[0].elements[1]
    const e3 = a3.panels[0].elements[1]
    expect(e3.width / e4.width).toBeCloseTo(297 / 210, 1)
    expect(a3.panels[0].elements[1].id).not.toBe(e4.id)
  })
})
