import { expect, test } from '@playwright/test'
import { PNG_1PX, canvasElements, createPamphlet, propValue, setProp } from './helpers'

test.beforeEach(async ({ page }) => createPamphlet(page))

test.describe('REQ-ELM-01 text', () => {
  test('content, formatting and list styles render on the canvas', async ({ page }) => {
    await page.getByTestId('add-text').click()
    await page.getByTestId('prop-text').fill('One\nTwo\nThree')
    await page.getByTestId('prop-text').blur()
    const el = canvasElements(page).first()
    await expect(el).toContainText('One')
    await page.getByTestId('prop-listStyle').selectOption('bullet')
    await expect(el.locator('ul li')).toHaveCount(3)
    await page.getByTestId('prop-listStyle').selectOption('numbered')
    await expect(el.locator('ol li')).toHaveCount(3)
    await page.getByTestId('prop-bold').click()
    await expect(el.locator('.ev-text')).toHaveCSS('font-weight', '700')
    await page.getByTestId('prop-align').selectOption('center')
    await expect(el.locator('.ev-text')).toHaveCSS('text-align', 'center')
    await page.getByTestId('prop-fontFamily').selectOption('serif')
    await expect(el.locator('.ev-text')).toHaveCSS('font-family', /Georgia/)
  })

  for (const [v, ok] of [
    ['4', true],
    ['200', true],
    ['3.99', false],
    ['200.01', false],
    ['', false],
  ] as const) {
    test(`font size "${v}" → ${ok ? 'valid' : 'invalid'} (BVA)`, async ({ page }) => {
      await page.getByTestId('add-text').click()
      await setProp(page, 'fontSize', v)
      if (ok) {
        await expect(page.getByTestId('prop-fontSize-error')).toHaveCount(0)
        expect(await propValue(page, 'fontSize')).toBe(Number(v))
      } else await expect(page.getByTestId('prop-fontSize-error')).toBeVisible()
    })
  }

  for (const [v, ok] of [
    ['#1A2B3C', true],
    ['#abc', false],
    ['red', false],
  ] as const) {
    test(`REQ-ELM-06 colour "${v}" → ${ok ? 'valid' : 'invalid'}`, async ({ page }) => {
      await page.getByTestId('add-text').click()
      await setProp(page, 'color', v)
      await expect(page.getByTestId('prop-color-error')).toHaveCount(ok ? 0 : 1)
    })
  }

  test('line height boundaries 0.8 / 3.01', async ({ page }) => {
    await page.getByTestId('add-text').click()
    await setProp(page, 'lineHeight', '0.8')
    await expect(page.getByTestId('prop-lineHeight-error')).toHaveCount(0)
    await setProp(page, 'lineHeight', '3.01')
    await expect(page.getByTestId('prop-lineHeight-error')).toBeVisible()
  })
})

test.describe('REQ-ELM-02 image upload (ECP 2.6)', () => {
  test('V PNG is added', async ({ page }) => {
    await page.getByTestId('add-image').setInputFiles({ name: 'dot.png', mimeType: 'image/png', buffer: PNG_1PX })
    await expect(canvasElements(page).first()).toHaveAttribute('data-element-type', 'image')
    await expect(canvasElements(page).first().locator('img')).toHaveAttribute('src', /^data:image\/png/)
  })
  test('I unsupported type is rejected with a message', async ({ page }) => {
    await page.getByTestId('add-image').setInputFiles({ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') })
    await expect(page.getByTestId('toast')).toContainText('Unsupported image type')
    await expect(canvasElements(page)).toHaveCount(0)
  })
  test('I larger than 10 MB is rejected', async ({ page }) => {
    await page.getByTestId('add-image').setInputFiles({ name: 'big.png', mimeType: 'image/png', buffer: Buffer.alloc(10 * 1024 * 1024 + 1) })
    await expect(page.getByTestId('toast')).toContainText('larger than 10 MB')
    await expect(canvasElements(page)).toHaveCount(0)
  })
  test('replace image, fit and opacity', async ({ page }) => {
    await page.getByTestId('add-image').setInputFiles({ name: 'dot.png', mimeType: 'image/png', buffer: PNG_1PX })
    await page.getByTestId('prop-replace-image').setInputFiles({ name: 'dot2.png', mimeType: 'image/png', buffer: PNG_1PX })
    await page.getByTestId('prop-fit').selectOption('contain')
    await expect(canvasElements(page).first().locator('img')).toHaveCSS('object-fit', 'contain')
    await setProp(page, 'opacity', '50')
    await expect(canvasElements(page).first().locator('img')).toHaveCSS('opacity', '0.5')
    await setProp(page, 'opacity', '101')
    await expect(page.getByTestId('prop-opacity-error')).toBeVisible()
  })
})

test.describe('REQ-ELM-03 shapes', () => {
  for (const kind of ['rect', 'ellipse', 'line'] as const) {
    test(`${kind} is added`, async ({ page }) => {
      await page.getByTestId(`add-${kind}`).click()
      await expect(canvasElements(page).first()).toHaveAttribute('data-element-type', kind)
    })
  }
  test('fill / no fill, stroke width boundaries', async ({ page }) => {
    await page.getByTestId('add-rect').click()
    await page.getByTestId('prop-noFill').check()
    await expect(canvasElements(page).first().locator('rect')).toHaveAttribute('fill', 'none')
    await setProp(page, 'strokeWidth', '20')
    await expect(page.getByTestId('prop-strokeWidth-error')).toHaveCount(0)
    await setProp(page, 'strokeWidth', '20.01')
    await expect(page.getByTestId('prop-strokeWidth-error')).toBeVisible()
  })
  test('line has no fill option and min thickness 1 mm', async ({ page }) => {
    await page.getByTestId('add-line').click()
    await expect(page.getByTestId('prop-noFill')).toHaveCount(0)
    await setProp(page, 'height', '1')
    await expect(page.getByTestId('prop-height-error')).toHaveCount(0)
    await setProp(page, 'height', '0.5')
    await expect(page.getByTestId('prop-height-error')).toBeVisible()
  })
})

test.describe('REQ-ELM-04 QR code (ECP 2.7)', () => {
  test('renders; empty and over-capacity data rejected; stays square', async ({ page }) => {
    await page.getByTestId('add-qr').click()
    await expect(canvasElements(page).first().locator('svg path')).toHaveCount(1)
    await page.getByTestId('prop-data').fill('')
    await page.getByTestId('prop-data').blur()
    await expect(page.getByTestId('prop-data-error')).toContainText('Enter a link')
    await page.getByTestId('prop-data').fill('a'.repeat(1300))
    await page.getByTestId('prop-data').blur()
    await expect(page.getByTestId('prop-data-error')).toHaveCount(0)
    await page.getByTestId('prop-errorCorrection').selectOption('H')
    await expect(page.getByTestId('prop-data-error')).toContainText('Too much data')
    await setProp(page, 'width', '40')
    expect(await propValue(page, 'height')).toBe(40)
  })
})

test.describe('REQ-ELM-05 table (ECP 2.8)', () => {
  test('edit cells and add/remove rows and columns within bounds', async ({ page }) => {
    await page.getByTestId('add-table').click()
    await expect(page.getByTestId('table-size')).toHaveText('3 rows × 2 columns')
    await page.getByTestId('cell-1-0').fill('Coffee')
    await page.getByTestId('cell-1-0').blur()
    await expect(canvasElements(page).first().locator('td').first()).toHaveText('Coffee')
    await page.getByTestId('table-add-col').click()
    await expect(page.getByTestId('table-size')).toHaveText('3 rows × 3 columns')
    for (let i = 0; i < 5; i++) await page.getByTestId('table-remove-row').click()
    await expect(page.getByTestId('table-size')).toHaveText('1 rows × 3 columns')
    for (let i = 0; i < 12; i++) await page.getByTestId('table-add-col').click()
    await expect(page.getByTestId('table-size')).toHaveText('1 rows × 10 columns')
    await page.getByTestId('prop-headerRow').uncheck()
    await expect(canvasElements(page).first().locator('th')).toHaveCount(0)
  })
})
