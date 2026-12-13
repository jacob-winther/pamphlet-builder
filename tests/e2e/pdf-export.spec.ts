import { expect, test } from '@playwright/test'
import { createPamphlet, exportPdf, mmToPt } from './helpers'

const order = (layout: any) => layout.pages.map((p: any) => [...p.slots].sort((a: any, b: any) => a.x - b.x).map((s: any) => s.panel))
const near = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThan(0.5)

test.describe('REQ-EXP-02 manual fold imposition per fold type', () => {
  const cases = [
    { fold: 'flat', paper: 'A4', pages: 2, size: [210, 297], order: [[1], [2]] },
    { fold: 'half', paper: 'A4', pages: 2, size: [297, 210], order: [[4, 1], [2, 3]] },
    { fold: 'trifold-letter', paper: 'A3', pages: 2, size: [420, 297], order: [[2, 6, 1], [3, 4, 5]] },
    { fold: 'trifold-z', paper: 'A4', pages: 2, size: [297, 210], order: [[1, 2, 3], [6, 5, 4]] },
    { fold: 'booklet', paper: 'A4', pages: 4, size: [297, 210], order: [[8, 1], [2, 7], [6, 3], [4, 5]] },
    { fold: 'two-up', paper: 'A4', pages: 2, size: [297, 210], order: [[1, 1], [2, 2]] },
    { fold: 'two-up', paper: 'A3', pages: 2, size: [420, 297], order: [[1, 1], [2, 2]] },
  ] as const
  for (const c of cases) {
    test(`${c.fold} ${c.paper}`, async ({ page }) => {
      await createPamphlet(page, { fold: c.fold, paper: c.paper })
      await page.getByTestId('add-text').click()
      const { doc, layout } = await exportPdf(page, { mode: 'manual' })
      expect(doc.getPageCount()).toBe(c.pages)
      const s = doc.getPage(0).getSize()
      near(s.width, mmToPt(c.size[0]))
      near(s.height, mmToPt(c.size[1]))
      expect(layout.mode).toBe('manual')
      expect(order(layout)).toEqual(c.order)
    })
  }
})

test.describe('REQ-EXP-03 booklet printer mode', () => {
  test('booklet: reading order, page size = panel size (A3 → 210 × 297)', async ({ page }) => {
    await createPamphlet(page, { fold: 'booklet', paper: 'A3', pages: 12 })
    const { doc, layout } = await exportPdf(page, { mode: 'finisher' })
    expect(doc.getPageCount()).toBe(12)
    near(doc.getPage(0).getSize().width, mmToPt(210))
    near(doc.getPage(0).getSize().height, mmToPt(297))
    expect(layout.pages.map((p: any) => p.slots[0].panel)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
  })
  test('half-fold: 4 reading-order pages; flip-edge choice hidden', async ({ page }) => {
    await createPamphlet(page, { fold: 'half' })
    await page.getByTestId('open-export').click()
    await page.getByTestId('mode-finisher').check()
    await expect(page.getByTestId('flip-short')).toHaveCount(0)
    await expect(page.getByTestId('preview-page')).toHaveCount(4)
    await expect(page.getByTestId('instructions')).toContainText('Booklet')
  })
  test('tri-fold: same imposed sheets as manual, with a note', async ({ page }) => {
    await createPamphlet(page, { fold: 'trifold-letter' })
    await page.getByTestId('open-export').click()
    await page.getByTestId('mode-finisher').check()
    await expect(page.getByTestId('finisher-same-note')).toBeVisible()
    await expect(page.getByTestId('instructions')).toContainText('Letter fold')
    await page.getByRole('button', { name: 'Cancel' }).click()
    const { doc, layout } = await exportPdf(page, { mode: 'finisher' })
    expect(doc.getPageCount()).toBe(2)
    expect(order(layout)).toEqual([[2, 6, 1], [3, 4, 5]])
  })
})

test.describe('REQ-EXP-04 duplex flip edge', () => {
  test('default short edge for folded formats; long edge rotates the backs', async ({ page }) => {
    await createPamphlet(page, { fold: 'half' })
    await page.getByTestId('open-export').click()
    await expect(page.getByTestId('flip-short')).toBeChecked()
    await expect(page.getByTestId('rotated-note')).toHaveCount(0)
    await page.getByTestId('flip-long').check()
    await expect(page.getByTestId('rotated-note')).toBeVisible()
    await page.getByRole('button', { name: 'Cancel' }).click()
    const { layout } = await exportPdf(page, { flip: 'long' })
    expect(layout.flipEdge).toBe('long')
    expect(layout.pages[0].slots.every((s: any) => !s.rotated)).toBe(true)
    expect(layout.pages[1].slots.every((s: any) => s.rotated)).toBe(true)
    expect(order(layout)[1]).toEqual([3, 2])
  })
  test('flat portrait defaults to long edge (no rotation)', async ({ page }) => {
    await createPamphlet(page, { fold: 'flat', orientation: 'portrait' })
    await page.getByTestId('open-export').click()
    await expect(page.getByTestId('flip-long')).toBeChecked()
    await expect(page.getByTestId('rotated-note')).toHaveCount(0)
  })
})

test.describe('REQ-EXP-05/07/08/10 dialog, metadata, file name', () => {
  test('preview shows panel names per sheet side; instructions listed', async ({ page }) => {
    await createPamphlet(page, { fold: 'half' })
    await page.getByTestId('open-export').click()
    await expect(page.getByTestId('preview-page')).toHaveCount(2)
    await expect(page.getByTestId('preview-page').first().getByTestId('preview-slot')).toHaveText(['Back', 'Cover'])
    await expect(page.getByTestId('preview-page').nth(1).getByTestId('preview-slot')).toHaveText(['Inside left', 'Inside right'])
    await expect(page.getByTestId('instructions')).toContainText('Flip on short edge')
    await expect(page.getByTestId('fold-marks')).toBeChecked()
  })
  test('fold marks option is not offered for flat pamphlets', async ({ page }) => {
    await createPamphlet(page, { fold: 'flat' })
    await page.getByTestId('open-export').click()
    await expect(page.getByTestId('fold-marks')).toHaveCount(0)
  })
  test('title metadata and sanitised file name', async ({ page }) => {
    await createPamphlet(page, { name: 'Kirkeblad æøå / jul?', fold: 'half' })
    const { doc, filename } = await exportPdf(page)
    expect(doc.getTitle()).toBe('Kirkeblad æøå / jul?')
    expect(doc.getCreator()).toBe('Pamphlet Builder')
    expect(filename).toBe('Kirkeblad æøå _ jul_.pdf')
  })
})

test.describe('REQ-NFR-02 performance', () => {
  test('8-page A4 booklet from a template at 300 DPI exports within the test timeout', async ({ page }) => {
    test.setTimeout(60_000)
    await createPamphlet(page, { template: 'events-wedding-booklet', paper: 'A4' })
    const start = Date.now()
    const { doc } = await exportPdf(page, { dpi: 300 })
    expect(doc.getPageCount()).toBe(4)
    expect(Date.now() - start).toBeLessThan(30_000)
  })
})

test.describe('REQ-FMT-02 REQ-EXP-05/07 2 per sheet (two-up)', () => {
  test('A5 panels, two copies per A4 sheet with a cut mark line, cut instructions', async ({ page }) => {
    await createPamphlet(page, { fold: 'two-up', name: 'Two up' })
    await expect(page.getByTestId('doc-format')).toHaveText('2 per sheet (cut)')
    await expect(page.getByTestId('panel-tab-1')).toBeVisible()
    await expect(page.getByTestId('panel-tab-2')).toHaveCount(0)
    await page.getByTestId('open-export').click()
    await expect(page.getByTestId('preview-page')).toHaveCount(2)
    await expect(page.getByTestId('preview-page').first().getByTestId('preview-slot')).toHaveText(['Front', 'Front'])
    await expect(page.getByTestId('instructions')).toContainText('cut along the fold')
    await expect(page.getByTestId('instructions')).toContainText('print 25 copies')
    await expect(page.getByTestId('fold-marks')).toBeChecked()
  })
  test('long edge rotates both copies on the back', async ({ page }) => {
    await createPamphlet(page, { fold: 'two-up' })
    const { layout } = await exportPdf(page, { mode: 'manual', flip: 'long' })
    expect(layout.foldType).toBe('two-up')
    const back = layout.pages[1]
    expect(back.slots.map((s: any) => [s.panel, s.rotated, Math.round(s.width * 10) / 10])).toEqual([
      [2, true, 148.5],
      [2, true, 148.5],
    ])
  })
})
