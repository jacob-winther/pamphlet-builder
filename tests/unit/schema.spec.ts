import { describe, expect, test } from 'vitest'
import { createBlankPamphlet, createElement } from '@/domain/factory'
import { parsePamphletFile, parseTemplateFile, serializePamphlet, serializeTemplate } from '@/domain/schema'
import { templateFromPamphlet } from '@/templates'

const valid = () => {
  const p = createBlankPamphlet({ name: 'Flyer', paperSize: 'A4', foldType: 'half' })
  p.panels[0].elements.push(createElement('text', { width: 148.5, height: 210 }))
  return p
}
const envelope = (pamphlet: unknown, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ kind: 'pamphlet-builder/pamphlet', schemaVersion: 1, pamphlet, ...extra })
const error = (text: string) => {
  const r = parsePamphletFile(text)
  return r.ok ? null : r.error
}

describe('REQ-LIB-08/09 pamphlet file import (ECP 2.9)', () => {
  test('V round trip: exported file imports with new ids and same content', () => {
    const p = valid()
    const r = parsePamphletFile(serializePamphlet(p))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.value.id).not.toBe(p.id)
    expect(r.value.panels[0].elements[0].id).not.toBe(p.panels[0].elements[0].id)
    expect(r.value.name).toBe('Flyer')
    expect(r.value.panels).toHaveLength(4)
    expect(r.value.panels[0].elements[0]).toMatchObject({ type: 'text', text: 'Text' })
  })
  test('V older schema version', () => expect(error(envelope(valid(), { schemaVersion: 0 }))).toBeNull())
  test('V booklet with 12 pages', () =>
    expect(error(envelope(createBlankPamphlet({ name: 'b', paperSize: 'A3', foldType: 'booklet', pageCount: 12 })))).toBeNull())
  test('I not JSON', () => expect(error('hello')).toBe('import.errors.invalidJson'))
  test('I empty object', () => expect(error('{}')).toBe('import.errors.wrongKind'))
  test('I JSON array', () => expect(error('[]')).toBe('import.errors.wrongKind'))
  test('I template file imported as pamphlet', () =>
    expect(error(serializeTemplate(templateFromPamphlet(valid(), 'T')))).toBe('import.errors.wrongKind'))
  test('I newer schema version', () => expect(error(envelope(valid(), { schemaVersion: 99 }))).toBe('import.errors.newerVersion'))
  test('I missing schema version', () =>
    expect(error(JSON.stringify({ kind: 'pamphlet-builder/pamphlet', pamphlet: valid() }))).toBe('import.errors.invalidContent'))
  test('I missing pamphlet body', () =>
    expect(error(JSON.stringify({ kind: 'pamphlet-builder/pamphlet', schemaVersion: 1 }))).toBe('import.errors.invalidContent'))

  const mutate = (fn: (p: Record<string, any>) => void) => {
    const p = JSON.parse(JSON.stringify(valid()))
    fn(p)
    return envelope(p)
  }
  test.each([
    ['bad paper size', (p: any) => (p.paperSize = 'A5')],
    ['bad fold type', (p: any) => (p.foldType = 'gatefold')],
    ['bad orientation', (p: any) => (p.orientation = 'square')],
    ['panel count ≠ fold type', (p: any) => p.panels.pop()],
    ['booklet with 10 panels', (p: any) => ((p.foldType = 'booklet'), (p.panels = [...p.panels, ...p.panels, p.panels[0], p.panels[1]]))],
    ['element width 0', (p: any) => (p.panels[0].elements[0].width = 0)],
    ['unknown element type', (p: any) => (p.panels[0].elements[0].type = 'video')],
    ['non-numeric geometry', (p: any) => (p.panels[0].elements[0].x = '10')],
    ['empty name', (p: any) => (p.name = '  ')],
    ['bad background colour', (p: any) => (p.panels[0].background = 'red')],
    ['panels not an array', (p: any) => (p.panels = {})],
  ])('I %s → invalidContent', (_, fn) => expect(error(mutate(fn))).toBe('import.errors.invalidContent'))
})

describe('REQ-TPL-07 template file import', () => {
  test('V round trip gets new id and category custom', () => {
    const t = templateFromPamphlet(valid(), 'My template')
    const r = parseTemplateFile(serializeTemplate(t))
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.value.id).not.toBe(t.id)
      expect(r.value.category).toBe('custom')
      expect(r.value.name).toBe('My template')
    }
  })
  test('I pamphlet file imported as template', () => {
    const r = parseTemplateFile(serializePamphlet(valid()))
    expect(r.ok ? null : r.error).toBe('import.errors.wrongKind')
  })
  test('I invalid JSON', () => {
    const r = parseTemplateFile('{')
    expect(r.ok ? null : r.error).toBe('import.errors.invalidJson')
  })
})
