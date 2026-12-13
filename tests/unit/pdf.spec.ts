import { describe, expect, test } from 'vitest'
import { PDFDocument } from 'pdf-lib'
import { impose } from '@/domain/imposition'
import { buildPdf, layoutMetadata } from '@/services/pdf'
import { safeFileName } from '@/services/files'
import { PNG_1PX } from './helpers'

const opts = { title: 'T', mode: 'manual' as const, foldType: 'half' as const, paperSize: 'A4' as const, flipEdge: 'short' as const, foldMarks: true }
const pages = () => impose({ paperSize: 'A4', foldType: 'half', orientation: 'portrait', pageCount: 4, mode: 'manual', flipEdge: 'short' })
const images = () => new Map([0, 1, 2, 3].map((i) => [i, { bytes: PNG_1PX, format: 'png' as const }]))

describe('REQ-EXP-08 metadata', () => {
  test('layout metadata uses 1-based sheets and panels', () => {
    const m = layoutMetadata(pages(), opts)
    expect(m.pages[0]).toMatchObject({ side: 'front', sheet: 1, width: 297, height: 210 })
    expect(m.pages[0].slots[0]).toMatchObject({ panel: 4, x: 0, width: 148.5, rotated: false })
  })
})

describe('REQ-EXP-02/05 buildPdf', () => {
  test('creates one page per output page', async () => {
    const doc = await PDFDocument.load(await buildPdf(pages(), images(), opts))
    expect(doc.getPageCount()).toBe(2)
  })
  test('missing panel image → error', async () => {
    const m = images()
    m.delete(2)
    await expect(buildPdf(pages(), m, opts)).rejects.toThrow(/panel 3/)
  })
  test('fold marks add drawing operators', async () => {
    const withMarks = await buildPdf(pages(), images(), opts)
    const without = await buildPdf(pages(), images(), { ...opts, foldMarks: false })
    expect(withMarks.length).toBeGreaterThan(without.length)
  })
})

describe('REQ-EXP-10 file name', () => {
  test.each([
    ['Summer/Concert?', 'Summer_Concert_'],
    ['Kirkeblad æøå', 'Kirkeblad æøå'],
    ['a:b*c', 'a_b_c'],
    ['   ', 'pamphlet'],
  ])('%s → %s', (inp, out) => expect(safeFileName(inp)).toBe(out))
})
