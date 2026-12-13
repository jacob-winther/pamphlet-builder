import { describe, expect, test } from 'vitest'
import { backSideRotated, impose, naturalFlipEdge, sheetSideOrder, type ImpositionParams } from '@/domain/imposition'
import type { FoldType } from '@/domain/types'

const base = (o: Partial<ImpositionParams>): ImpositionParams => ({
  paperSize: 'A4',
  foldType: 'half',
  orientation: 'portrait',
  pageCount: 8,
  mode: 'manual',
  flipEdge: 'short',
  ...o,
})
/** 1-based panel numbers per page, left to right. */
const order = (p: ImpositionParams) => impose(p).map((pg) => pg.slots.map((s) => s.panelIndex + 1))

describe('REQ-EXP-02 manual imposition (table 4.8.1)', () => {
  test('flat: front 1, back 2', () => expect(order(base({ foldType: 'flat', flipEdge: 'long' }))).toEqual([[1], [2]]))
  test('half-fold: front [4,1], back [2,3]', () => expect(order(base({ foldType: 'half' }))).toEqual([[4, 1], [2, 3]]))
  test('tri-fold letter: front [2,6,1], back [3,4,5]', () =>
    expect(order(base({ foldType: 'trifold-letter' }))).toEqual([[2, 6, 1], [3, 4, 5]]))
  test('tri-fold Z: front [1,2,3], back [6,5,4]', () =>
    expect(order(base({ foldType: 'trifold-z' }))).toEqual([[1, 2, 3], [6, 5, 4]]))
  test('booklet 8 (min): sheet 1 [8,1]/[2,7], sheet 2 [6,3]/[4,5]', () =>
    expect(order(base({ foldType: 'booklet', pageCount: 8 }))).toEqual([[8, 1], [2, 7], [6, 3], [4, 5]]))
  test('booklet 12', () =>
    expect(order(base({ foldType: 'booklet', pageCount: 12 }))).toEqual([[12, 1], [2, 11], [10, 3], [4, 9], [8, 5], [6, 7]]))

  test('booklet property: for every n in 8..64 step 4 each panel appears once and facing pages sum to n+1', () => {
    for (let n = 8; n <= 64; n += 4) {
      const pages = order(base({ foldType: 'booklet', pageCount: n }))
      expect(pages).toHaveLength(n / 2)
      const all = pages.flat().sort((a, b) => a - b)
      expect(all).toEqual(Array.from({ length: n }, (_, i) => i + 1))
      for (const [l, r] of pages) expect(l + r).toBe(n + 1)
    }
  })

  test('booklet 64 (max) produces 16 sheets / 32 pages', () => {
    const pages = impose(base({ foldType: 'booklet', pageCount: 64 }))
    expect(pages).toHaveLength(32)
    expect(pages[31].sheet).toBe(15)
  })

  test('output page size = sheet size; slots tile the sheet without gaps', () => {
    for (const fold of ['half', 'trifold-letter', 'trifold-z', 'booklet'] as FoldType[]) {
      for (const pg of impose(base({ foldType: fold, paperSize: 'A3' }))) {
        expect(pg.width).toBe(420)
        expect(pg.height).toBe(297)
        const sorted = [...pg.slots].sort((a, b) => a.x - b.x)
        let x = 0
        for (const s of sorted) {
          expect(s.x).toBeCloseTo(x)
          x += s.width
        }
        expect(x).toBeCloseTo(420)
      }
    }
  })

  test('letter fold: fold-in panel is narrow on both sides at the matching sheet edge', () => {
    const [front, back] = impose(base({ foldType: 'trifold-letter' }))
    expect(front.slots[0].width).toBeCloseTo(97.667, 2) // outside left = flap
    expect(back.slots[2].width).toBeCloseTo(97.667, 2) // inside right
    expect(front.foldLines.map((f) => Math.round(f * 100) / 100)).toEqual([97.67, 197.33])
    expect(back.foldLines.map((f) => Math.round(f * 100) / 100)).toEqual([99.67, 199.33])
  })

  test('fold lines: half at L/2, Z at L/3 and 2L/3, flat none', () => {
    expect(impose(base({ foldType: 'half' }))[0].foldLines).toEqual([148.5])
    expect(impose(base({ foldType: 'trifold-z' }))[0].foldLines).toEqual([99, 198])
    expect(impose(base({ foldType: 'flat', flipEdge: 'long' }))[0].foldLines).toEqual([])
  })
})

describe('REQ-EXP-03 booklet printer (finisher) mode', () => {
  test.each([
    ['half', 4],
    ['booklet', 8],
  ] as const)('%s: one page per panel at panel size, reading order', (fold, n) => {
    const pages = impose(base({ foldType: fold, mode: 'finisher', pageCount: n }))
    expect(pages.map((p) => p.slots[0].panelIndex + 1)).toEqual(Array.from({ length: n }, (_, i) => i + 1))
    for (const p of pages) {
      expect(p.width).toBe(148.5)
      expect(p.height).toBe(210)
      expect(p.slots[0].rotated).toBe(false)
    }
  })
  test.each(['flat', 'trifold-letter', 'trifold-z'] as const)('%s: same as manual', (fold) => {
    const o = { foldType: fold, flipEdge: naturalFlipEdge(fold, 'portrait') }
    expect(impose(base({ ...o, mode: 'finisher' }))).toEqual(impose(base({ ...o, mode: 'manual' })))
  })
  test('finisher reading order is never rotated, regardless of flip edge', () => {
    const pages = impose(base({ foldType: 'booklet', mode: 'finisher', flipEdge: 'long' }))
    expect(pages.every((p) => p.slots.every((s) => !s.rotated))).toBe(true)
  })
})

describe('REQ-EXP-04 duplex flip edge', () => {
  test.each([
    ['half', 'portrait', 'short', false],
    ['half', 'portrait', 'long', true],
    ['flat', 'portrait', 'long', false],
    ['flat', 'portrait', 'short', true],
    ['flat', 'landscape', 'short', false],
    ['flat', 'landscape', 'long', true],
  ] as const)('%s/%s with %s edge → backs rotated: %s', (fold, orient, flip, rotated) => {
    expect(backSideRotated(fold, orient, flip)).toBe(rotated)
    const pages = impose(base({ foldType: fold, orientation: orient, flipEdge: flip }))
    expect(pages.filter((p) => p.side === 'front').every((p) => p.slots.every((s) => !s.rotated))).toBe(true)
    expect(pages.filter((p) => p.side === 'back').every((p) => p.slots.every((s) => s.rotated === rotated))).toBe(true)
  })

  test('natural flip edge: landscape sheet → short, portrait sheet → long', () => {
    expect(naturalFlipEdge('half', 'portrait')).toBe('short')
    expect(naturalFlipEdge('flat', 'portrait')).toBe('long')
    expect(naturalFlipEdge('flat', 'landscape')).toBe('short')
  })

  test('rotated back side mirrors slot positions (half-fold back: [3,2])', () => {
    const back = impose(base({ foldType: 'half', flipEdge: 'long' }))[1]
    expect(back.slots.map((s) => [s.panelIndex + 1, s.x])).toEqual([
      [2, 148.5],
      [3, 0],
    ])
  })

  test('rotated letter fold back mirrors fold lines', () => {
    const back = impose(base({ foldType: 'trifold-letter', flipEdge: 'long' }))[1]
    expect(back.foldLines.map((f) => Math.round(f * 100) / 100)).toEqual([97.67, 197.33])
  })
})

describe('sheetSideOrder', () => {
  test('booklet sheets = n/4', () => expect(sheetSideOrder('booklet', 16)).toHaveLength(4))
})

describe('REQ-EXP-02/03/04/05 2 per sheet (two-up, ECP 2.10)', () => {
  test('front = panel 1 twice, back = panel 2 twice', () => expect(order(base({ foldType: 'two-up' }))).toEqual([[1, 1], [2, 2]]))
  test.each([
    ['A4', 297, 210, 148.5],
    ['A3', 420, 297, 210],
  ] as const)('%s: landscape sheet, two half-sheet copies, cut line in the middle', (paperSize, w, h, half) => {
    const pages = impose(base({ foldType: 'two-up', paperSize }))
    expect(pages).toHaveLength(2)
    for (const pg of pages) {
      expect([pg.width, pg.height]).toEqual([w, h])
      expect(pg.slots.map((s) => [s.x, s.width, s.height])).toEqual([
        [0, half, h],
        [half, half, h],
      ])
      expect(pg.foldLines).toEqual([half])
    }
  })
  test('natural flip edge is short; long edge rotates both back copies', () => {
    expect(naturalFlipEdge('two-up', 'portrait')).toBe('short')
    const back = impose(base({ foldType: 'two-up', flipEdge: 'long' }))[1]
    expect(back.slots.every((s) => s.rotated && s.panelIndex === 1)).toBe(true)
    expect(back.foldLines).toEqual([148.5])
  })
  test('finisher mode is the same as manual', () =>
    expect(impose(base({ foldType: 'two-up', mode: 'finisher' }))).toEqual(impose(base({ foldType: 'two-up' }))))
})
