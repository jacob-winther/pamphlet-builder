import { describe, expect, test } from 'vitest'
import {
  FOLD_TYPES,
  PAPER_MM,
  PAPER_SIZES,
  isFoldType,
  isOrientation,
  isPaperSize,
  letterFoldWidths,
  panelCount,
  panelLabels,
  panelSize,
  paperScaleFactor,
  sheetSize,
} from '@/domain/paper'

describe('REQ-FMT-01 paper sizes', () => {
  test('A4 and A3 portrait dimensions in mm', () => {
    expect(PAPER_MM.A4).toEqual({ width: 210, height: 297 })
    expect(PAPER_MM.A3).toEqual({ width: 297, height: 420 })
  })
  test.each([
    ['A4', true],
    ['A3', true],
    ['A5', false],
    ['Letter', false],
    ['', false],
    [3, false],
  ])('isPaperSize(%s) = %s', (v, ok) => expect(isPaperSize(v)).toBe(ok))
  test.each([
    ['gatefold', false],
    ['half', true],
  ])('isFoldType(%s) = %s', (v, ok) => expect(isFoldType(v)).toBe(ok))
  test.each([
    ['portrait', true],
    ['square', false],
  ])('isOrientation(%s) = %s', (v, ok) => expect(isOrientation(v)).toBe(ok))
})

describe('REQ-FMT-02 panel count and geometry (all 12 paper × fold classes)', () => {
  const expected = {
    A4: { flat: [210, 297], half: [148.5, 210], 'trifold-z': [99, 210], booklet: [148.5, 210], 'two-up': [148.5, 210] },
    A3: { flat: [297, 420], half: [210, 297], 'trifold-z': [140, 297], booklet: [210, 297], 'two-up': [210, 297] },
  } as const

  for (const paper of PAPER_SIZES) {
    for (const fold of FOLD_TYPES) {
      test(`${paper} ${fold}`, () => {
        const n = panelCount(fold, 8)
        expect(n).toBe({ flat: 2, half: 4, 'trifold-letter': 6, 'trifold-z': 6, booklet: 8, 'two-up': 2 }[fold])
        const sheet = sheetSize(paper, fold, 'portrait')
        if (fold === 'trifold-letter') {
          const w = letterFoldWidths(paper)
          expect(w.full - w.foldIn).toBeCloseTo(2)
          // Panels per side fill the sheet exactly.
          expect(2 * w.full + w.foldIn).toBeCloseTo(sheet.width)
          expect(panelSize(paper, fold, 'portrait', 1).width).toBeCloseTo(w.foldIn)
          expect(panelSize(paper, fold, 'portrait', 4).width).toBeCloseTo(w.foldIn)
          expect(panelSize(paper, fold, 'portrait', 0).width).toBeCloseTo(w.full)
        } else {
          const [w, h] = expected[paper][fold]
          expect(panelSize(paper, fold, 'portrait', 0)).toEqual({ width: w, height: h })
        }
      })
    }
  }

  test('A4 tri-fold letter widths are 99.67 / 97.67 mm', () => {
    const w = letterFoldWidths('A4')
    expect(w.full).toBeCloseTo(99.667, 2)
    expect(w.foldIn).toBeCloseTo(97.667, 2)
  })

  test('folded formats always use a landscape sheet; flat follows orientation (A5)', () => {
    expect(sheetSize('A4', 'half', 'landscape')).toEqual({ width: 297, height: 210 })
    expect(sheetSize('A4', 'flat', 'portrait')).toEqual({ width: 210, height: 297 })
    expect(sheetSize('A4', 'flat', 'landscape')).toEqual({ width: 297, height: 210 })
    expect(sheetSize('A4', 'two-up', 'portrait')).toEqual({ width: 297, height: 210 })
  })

  test.each([8, 12, 64])('booklet panel count follows page count %i', (n) => {
    expect(panelCount('booklet', n)).toBe(n)
  })
})

describe('REQ-FMT-03 panel names in reading order', () => {
  test('flat', () => expect(panelLabels('flat', 2).map((l) => l.key)).toEqual(['panels.front', 'panels.back']))
  test('2 per sheet', () => expect(panelLabels('two-up', 2).map((l) => l.key)).toEqual(['panels.front', 'panels.back']))
  test('half', () =>
    expect(panelLabels('half', 4).map((l) => l.key)).toEqual(['panels.cover', 'panels.insideLeft', 'panels.insideRight', 'panels.back']))
  test('letter', () =>
    expect(panelLabels('trifold-letter', 6).map((l) => l.key)).toEqual([
      'panels.cover', 'panels.insideFlap', 'panels.insideLeft', 'panels.insideMiddle', 'panels.insideRight', 'panels.back',
    ]))
  test('Z', () => {
    const l = panelLabels('trifold-z', 6)
    expect(l[0].key).toBe('panels.cover')
    expect(l[1]).toEqual({ key: 'panels.panelN', params: { n: 2 } })
    expect(l[5].key).toBe('panels.back')
  })
  test('booklet 12', () => {
    const l = panelLabels('booklet', 12)
    expect(l).toHaveLength(12)
    expect(l[0].key).toBe('panels.cover')
    expect(l[1]).toEqual({ key: 'panels.pageN', params: { n: 2 } })
    expect(l[10]).toEqual({ key: 'panels.pageN', params: { n: 11 } })
    expect(l[11].key).toBe('panels.back')
  })
})

describe('REQ-FMT-04 scale factor between paper sizes', () => {
  test('A4→A3 = 297/210, A3→A4 = 210/297, same = 1', () => {
    expect(paperScaleFactor('A4', 'A3')).toBeCloseTo(297 / 210)
    expect(paperScaleFactor('A3', 'A4')).toBeCloseTo(210 / 297)
    expect(paperScaleFactor('A4', 'A4')).toBe(1)
  })
})
