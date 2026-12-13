import { expect, type Download, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { PDFDocument, PDFName, type PDFString } from 'pdf-lib'

export interface CreateOptions {
  name?: string
  paper?: 'A4' | 'A3'
  fold?: 'flat' | 'half' | 'trifold-letter' | 'trifold-z' | 'booklet' | 'two-up'
  orientation?: 'portrait' | 'landscape'
  pages?: number
  template?: string
}

/** Create a pamphlet through the UI and wait for the editor. */
export async function createPamphlet(page: Page, o: CreateOptions = {}) {
  await page.goto(o.template ? `/#/new?template=${o.template}` : '/#/new')
  await expect(page.getByTestId('new-pamphlet-form')).toBeVisible()
  if (o.name !== undefined) await page.getByTestId('new-name').fill(o.name)
  else if (!o.template) await page.getByTestId('new-name').fill('Test pamphlet')
  if (o.paper) await page.getByTestId(`paper-${o.paper}`).check()
  if (o.fold && !o.template) await page.getByTestId(`fold-${o.fold}`).check({ force: true })
  if (o.orientation) await page.getByTestId(`orientation-${o.orientation}`).check()
  if (o.pages !== undefined) await page.getByTestId('new-page-count').fill(String(o.pages))
  await page.getByTestId('create-pamphlet').click()
  await expect(page.getByTestId('editor')).toBeVisible()
}

export const canvasElements = (page: Page) => page.getByTestId('canvas').getByTestId('element')

/** Click an element on the canvas. A selected element is covered by its selection frame, so click through. */
export const clickElement = (page: Page, index = 0) => canvasElements(page).nth(index).click({ force: true })

export async function setProp(page: Page, field: string, value: string) {
  const input = page.getByTestId(`prop-${field}`)
  await input.fill(value)
  await input.press('Enter')
}

export async function propValue(page: Page, field: string): Promise<number> {
  return Number(await page.getByTestId(`prop-${field}`).inputValue())
}

export async function waitSaved(page: Page) {
  await expect(page.getByTestId('save-state')).toHaveText(/saved|gemt/i)
}

export async function download(page: Page, trigger: () => Promise<void>): Promise<{ d: Download; bytes: Buffer }> {
  const [d] = await Promise.all([page.waitForEvent('download'), trigger()])
  const path = await d.path()
  return { d, bytes: await readFile(path!) }
}

export async function exportPdf(page: Page, opts: { mode?: 'manual' | 'finisher'; flip?: 'short' | 'long'; dpi?: 150 | 300 } = {}) {
  await page.getByTestId('open-export').click()
  await expect(page.getByTestId('export-dialog')).toBeVisible()
  if (opts.mode) await page.getByTestId(`mode-${opts.mode}`).check()
  if (opts.flip) await page.getByTestId(`flip-${opts.flip}`).check()
  await page.getByTestId('dpi').selectOption(String(opts.dpi ?? 150))
  const { d, bytes } = await download(page, () => page.getByTestId('download-pdf').click())
  const doc = await PDFDocument.load(bytes)
  const info = (doc as unknown as { getInfoDict(): { get(n: PDFName): PDFString } }).getInfoDict()
  const layout = JSON.parse(info.get(PDFName.of('PamphletLayout')).decodeText())
  return { doc, layout, filename: d.suggestedFilename() }
}

export const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
)

export const mmToPt = (mm: number) => (mm * 72) / 25.4
