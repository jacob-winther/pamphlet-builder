import { beforeEach, describe, expect, test, vi } from 'vitest'
import { PDFDocument, PDFName, PDFString } from 'pdf-lib'
import { createBlankPamphlet } from '@/domain/factory'
import type { FoldType, Orientation, PaperSize } from '@/domain/types'
import * as files from '@/services/files'
import { useEditorStore } from '@/stores/editor'
import { setRasterizer, useExporterStore } from '@/stores/exporter'
import { useLibraryStore } from '@/stores/library'
import { useNotificationsStore } from '@/stores/notifications'
import { PNG_1PX } from '../helpers'

async function open(fold: FoldType, o: { paper?: PaperSize; orientation?: Orientation; pages?: number; name?: string } = {}) {
  const p = createBlankPamphlet({ name: o.name ?? 'Doc', paperSize: o.paper ?? 'A4', foldType: fold, orientation: o.orientation, pageCount: o.pages })
  await useLibraryStore().save(p)
  await useEditorStore().open(p.id)
  const ex = useExporterStore()
  ex.openDialog()
  return ex
}

let downloaded: { blob: Blob; name: string } | null = null
beforeEach(() => {
  downloaded = null
  setRasterizer(async () => ({ bytes: PNG_1PX, format: 'png' }))
  vi.spyOn(files, 'downloadBlob').mockImplementation((blob, name) => {
    downloaded = { blob, name }
  })
})

async function pdf() {
  const doc = await PDFDocument.load(new Uint8Array(await downloaded!.blob.arrayBuffer()))
  const info = (doc as unknown as { getInfoDict(): { get(n: PDFName): PDFString } }).getInfoDict()
  return { doc, layout: JSON.parse(info.get(PDFName.of('PamphletLayout')).decodeText()) }
}
const pt = (mm: number) => (mm * 72) / 25.4

describe('REQ-EXP-04 default flip edge', () => {
  test.each([
    ['half', 'portrait', 'short'],
    ['flat', 'portrait', 'long'],
    ['flat', 'landscape', 'short'],
  ] as const)('%s %s → %s', async (fold, orientation, edge) => {
    expect((await open(fold, { orientation })).flipEdge).toBe(edge)
  })
})

describe('REQ-EXP-01..10 PDF output', () => {
  test('manual half-fold A4: 2 pages, landscape A4, imposed layout metadata, title', async () => {
    const ex = await open('half', { name: 'Summer/Concert?' })
    expect(await ex.exportPdf()).toBe(true)
    expect(downloaded!.name).toBe('Summer_Concert_.pdf')
    const { doc, layout } = await pdf()
    expect(doc.getPageCount()).toBe(2)
    const { width, height } = doc.getPage(0).getSize()
    expect(width).toBeCloseTo(pt(297), 1)
    expect(height).toBeCloseTo(pt(210), 1)
    expect(doc.getTitle()).toBe('Summer/Concert?')
    expect(doc.getCreator()).toBe('Pamphlet Builder')
    expect(layout).toMatchObject({ mode: 'manual', foldType: 'half', paperSize: 'A4', flipEdge: 'short' })
    expect(layout.pages.map((p: any) => p.slots.map((s: any) => s.panel))).toEqual([[4, 1], [2, 3]])
    expect(ex.open).toBe(false)
  })
  test('finisher booklet 8 A3: 8 reading-order pages at panel size (210×297)', async () => {
    const ex = await open('booklet', { paper: 'A3', pages: 8 })
    ex.setOptions({ mode: 'finisher' })
    expect(ex.readingOrder).toBe(true)
    await ex.exportPdf()
    const { doc, layout } = await pdf()
    expect(doc.getPageCount()).toBe(8)
    expect(doc.getPage(3).getSize().width).toBeCloseTo(pt(210), 1)
    expect(layout.pages.map((p: any) => p.slots[0].panel)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
  })
  test('finisher letter fold = manual sheets', async () => {
    const ex = await open('trifold-letter')
    ex.setOptions({ mode: 'finisher' })
    expect(ex.readingOrder).toBe(false)
    await ex.exportPdf()
    const { doc, layout } = await pdf()
    expect(doc.getPageCount()).toBe(2)
    expect(layout.pages[0].slots.map((s: any) => s.panel)).toEqual([2, 6, 1])
  })
  test('long-edge flip rotates back sides (metadata)', async () => {
    const ex = await open('trifold-z')
    ex.setOptions({ flipEdge: 'long' })
    expect(ex.backsRotated).toBe(true)
    await ex.exportPdf()
    const { layout } = await pdf()
    expect(layout.pages[0].slots.every((s: any) => !s.rotated)).toBe(true)
    expect(layout.pages[1].slots.every((s: any) => s.rotated)).toBe(true)
    // Positions are mirrored: sorted left to right the back reads 4, 5, 6 instead of 6, 5, 4.
    const byX = [...layout.pages[1].slots].sort((a: any, b: any) => a.x - b.x)
    expect(byX.map((s: any) => s.panel)).toEqual([4, 5, 6])
  })
  test('REQ-EXP-06 only 150/300 DPI accepted; rasterizer receives DPI', async () => {
    const calls: number[] = []
    setRasterizer(async (_p, _s, dpi) => (calls.push(dpi), { bytes: PNG_1PX, format: 'png' }))
    const ex = await open('flat')
    ex.setOptions({ dpi: 72 as 150 })
    expect(ex.dpi).toBe(300)
    ex.setOptions({ dpi: 150 })
    await ex.exportPdf()
    expect(calls).toEqual([150, 150])
  })
  test('REQ-EXP-09 progress counts unique panels; failure notifies and keeps dialog open', async () => {
    const ex = await open('booklet', { pages: 12 })
    await ex.exportPdf()
    expect(ex.progress).toEqual({ done: 12, total: 12 })
    setRasterizer(async () => {
      throw new Error('boom')
    })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    ex.openDialog()
    expect(await ex.exportPdf()).toBe(false)
    expect(ex.open).toBe(true)
    expect(ex.running).toBe(false)
    expect(useNotificationsStore().items.at(-1)?.key).toBe('notify.exportFailed')
  })
})

describe('REQ-EXP-07 instructions', () => {
  test('manual letter fold', async () => {
    const ex = await open('trifold-letter')
    expect(ex.instructions.map((i) => i.key)).toEqual([
      'instructions.common.paper',
      'instructions.common.duplex',
      'instructions.common.flipShort',
      'instructions.common.actualSize',
      'instructions.fold.trifoldLetter',
    ])
  })
  test('finisher Z-fold adds the finisher fold setting', async () => {
    const ex = await open('trifold-z')
    ex.setOptions({ mode: 'finisher', flipEdge: 'long' })
    const keys = ex.instructions.map((i) => i.key)
    expect(keys).toContain('instructions.finisherFold.trifoldZ')
    expect(keys).toContain('instructions.common.flipLong')
  })
  test('2 per sheet: cut instructions and half the copies', async () => {
    const ex = await open('two-up')
    expect(ex.readingOrder).toBe(false)
    expect(ex.hasFolds).toBe(true)
    expect(ex.instructions.map((i) => i.key)).toEqual([
      'instructions.common.paper',
      'instructions.common.duplex',
      'instructions.common.flipShort',
      'instructions.common.actualSize',
      'instructions.fold.twoUp',
      'instructions.common.twoUpCopies',
    ])
    ex.setOptions({ mode: 'finisher' })
    expect(ex.instructions.map((i) => i.key)).toContain('instructions.finisherFold.twoUp')
  })
  test('finisher booklet → booklet driver instructions', async () => {
    const ex = await open('booklet', { pages: 16 })
    ex.setOptions({ mode: 'finisher' })
    expect(ex.instructions[0]).toMatchObject({ key: 'instructions.finisher.pages', params: { count: 16 } })
    expect(ex.instructions.map((i) => i.key)).toContain('instructions.finisher.booklet')
  })
  test('manual booklet sheet count = n/4', async () => {
    const ex = await open('booklet', { pages: 16 })
    expect(ex.instructions[0]).toMatchObject({ key: 'instructions.common.paper', params: { sheets: 4 } })
  })
})
