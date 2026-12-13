import { describe, expect, test } from 'vitest'
import {
  changePaperSize,
  clonePamphlet,
  copyName,
  createBlankPamphlet,
  createElement,
  removedPagesWithContent,
  resizeBooklet,
} from '@/domain/factory'
import type { Pamphlet } from '@/domain/types'

describe('REQ-LIB-02 blank pamphlet', () => {
  test.each([
    ['flat', 2],
    ['half', 4],
    ['trifold-letter', 6],
    ['trifold-z', 6],
  ] as const)('%s has %i blank white panels', (fold, n) => {
    const p = createBlankPamphlet({ name: ' X ', paperSize: 'A4', foldType: fold })
    expect(p.panels).toHaveLength(n)
    expect(p.panels.every((x) => x.background === '#ffffff' && x.elements.length === 0)).toBe(true)
    expect(p.name).toBe('X')
  })
  test('booklet uses page count', () =>
    expect(createBlankPamphlet({ name: 'B', paperSize: 'A3', foldType: 'booklet', pageCount: 16 }).panels).toHaveLength(16))
  test('REQ-FMT-06/A5 orientation is forced to portrait for folded formats', () => {
    expect(createBlankPamphlet({ name: 'a', paperSize: 'A4', foldType: 'half', orientation: 'landscape' }).orientation).toBe('portrait')
    expect(createBlankPamphlet({ name: 'a', paperSize: 'A4', foldType: 'flat', orientation: 'landscape' }).orientation).toBe('landscape')
  })
})

describe('REQ-EDT-04 new elements are centred', () => {
  test.each(['text', 'image', 'rect', 'ellipse', 'line', 'qr', 'table'] as const)('%s', (kind) => {
    const size = { width: 148.5, height: 210 }
    const el = createElement(kind, size)
    expect(el.x + el.width / 2).toBeCloseTo(74.25, 1)
    expect(el.y + el.height / 2).toBeCloseTo(105, 1)
    if (el.type === 'qr') expect(el.width).toBe(el.height)
  })
})

describe('REQ-LIB-06 duplicate / copy name', () => {
  test('clone gets new ids everywhere', () => {
    const p = createBlankPamphlet({ name: 'a', paperSize: 'A4', foldType: 'half' })
    p.panels[0].elements.push(createElement('text', { width: 100, height: 100 }))
    const c = clonePamphlet(p)
    expect(c.id).not.toBe(p.id)
    expect(c.panels[0].id).not.toBe(p.panels[0].id)
    expect(c.panels[0].elements[0].id).not.toBe(p.panels[0].elements[0].id)
    expect(c.panels[0].elements[0]).toMatchObject({ type: 'text', text: 'Text' })
  })
  test('copy name is truncated to 100 characters', () => {
    expect(copyName('Copy of', 'Flyer')).toBe('Copy of Flyer')
    expect(copyName('Copy of', 'x'.repeat(100))).toHaveLength(100)
  })
})

describe('REQ-FMT-04 paper size change scales content', () => {
  test('A4 → A3 scales by 297/210 and back', () => {
    const p: Pamphlet = createBlankPamphlet({ name: 'a', paperSize: 'A4', foldType: 'half' })
    const t = createElement('text', { width: 148.5, height: 210 })
    if (t.type !== 'text') throw new Error()
    Object.assign(t, { x: 10, y: 20, width: 30, height: 40, fontSize: 10 })
    const s = createElement('rect', { width: 148.5, height: 210 })
    if (s.type !== 'shape') throw new Error()
    Object.assign(s, { strokeWidth: 1, cornerRadius: 2 })
    p.panels[0].elements.push(t, s)
    const a3 = changePaperSize(p, 'A3')
    const f = 297 / 210
    expect(a3.paperSize).toBe('A3')
    expect(a3.panels[0].elements[0]).toMatchObject({ x: 14.14, y: 28.29, width: 42.43, height: 56.57, fontSize: 14.14 })
    expect(a3.panels[0].elements[1]).toMatchObject({ strokeWidth: Math.round(f * 100) / 100, cornerRadius: 2.83 })
    const back = changePaperSize(a3, 'A4')
    expect(back.panels[0].elements[0].x).toBeCloseTo(10, 1)
  })
  test('same paper → unchanged', () => {
    const p = createBlankPamphlet({ name: 'a', paperSize: 'A4', foldType: 'half' })
    expect(changePaperSize(p, 'A4').panels).toBe(p.panels)
  })
})

describe('REQ-FMT-05 booklet page count change', () => {
  const booklet = () => {
    const p = createBlankPamphlet({ name: 'b', paperSize: 'A4', foldType: 'booklet', pageCount: 12 })
    p.panels[11].background = '#123456' // back cover marker
    return p
  }
  test('increase inserts blank pages before the back cover', () => {
    const p = booklet()
    const r = resizeBooklet(p.panels, 16)
    expect(r).toHaveLength(16)
    expect(r[15].background).toBe('#123456')
    expect(r.slice(11, 15).every((x) => x.elements.length === 0)).toBe(true)
  })
  test('decrease removes pages before the back cover', () => {
    const p = booklet()
    const r = resizeBooklet(p.panels, 8)
    expect(r).toHaveLength(8)
    expect(r[7].background).toBe('#123456')
    expect(r[6].id).toBe(p.panels[6].id)
  })
  test('same count returns the same array', () => {
    const p = booklet()
    expect(resizeBooklet(p.panels, 12)).toBe(p.panels)
  })
  test('removedPagesWithContent lists only removed pages that have elements', () => {
    const p = booklet()
    p.panels[8].elements.push(createElement('text', { width: 100, height: 100 }))
    p.panels[2].elements.push(createElement('text', { width: 100, height: 100 }))
    expect(removedPagesWithContent(p.panels, 8)).toEqual([8])
    expect(removedPagesWithContent(p.panels, 16)).toEqual([])
  })
})
