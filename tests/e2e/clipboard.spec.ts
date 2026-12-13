import { expect, test, type Page } from '@playwright/test'
import { canvasElements, clickElement, createPamphlet, PNG_1PX } from './helpers'

/**
 * REQ-ELM-07: paste an image from the system clipboard. The main flow uses the browser's real
 * clipboard (permissions granted); edge classes dispatch a paste event with chosen content.
 */
test.use({ permissions: ['clipboard-read', 'clipboard-write'] })

const B64 = PNG_1PX.toString('base64')

/** Put a PNG on the system clipboard, as copying an image in another app does. */
async function copyImageToClipboard(page: Page) {
  await page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': new Blob([bytes], { type: 'image/png' }) })])
  }, B64)
}

/** Dispatch a paste event with the given files at the focused element. */
async function pasteFiles(page: Page, files: Array<{ name: string; type: string; size?: number }>) {
  await page.evaluate(
    ([list, b64]) => {
      const dt = new DataTransfer()
      for (const f of list) {
        const content = f.size !== undefined ? new Uint8Array(f.size) : Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
        dt.items.add(new File([content], f.name, { type: f.type }))
      }
      const target = document.activeElement ?? document.body
      target.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
    },
    [files, B64] as const,
  )
}

test.describe('REQ-ELM-07 paste image from the clipboard', () => {
  test('Ctrl/Cmd+V with an image on the clipboard adds it to the active panel, selected and undoable', async ({ page }) => {
    await createPamphlet(page, { fold: 'half' })
    await copyImageToClipboard(page)
    await page.getByTestId('panel-tab-2').click()
    await page.keyboard.press('ControlOrMeta+v')
    await expect(canvasElements(page)).toHaveCount(1)
    await expect(canvasElements(page).first().locator('img')).toHaveAttribute('src', /^data:image\/png;base64,/)
    await expect(page.getByTestId('prop-fit')).toBeVisible()
    await page.getByTestId('undo').click()
    await expect(canvasElements(page)).toHaveCount(0)
  })

  test('copying an element afterwards replaces the clipboard image, so the element is pasted', async ({ page }) => {
    await createPamphlet(page, { fold: 'half' })
    await copyImageToClipboard(page)
    await page.getByTestId('add-rect').click()
    await clickElement(page)
    await page.keyboard.press('ControlOrMeta+c')
    await page.getByTestId('panel-tab-1').click()
    await page.keyboard.press('ControlOrMeta+v')
    await expect(canvasElements(page)).toHaveCount(1)
    await expect(canvasElements(page).first().locator('img')).toHaveCount(0)
    await expect(page.getByTestId('prop-fit')).toHaveCount(0)
  })

})

test.describe('REQ-ELM-07 clipboard classes (ECP 2.14)', () => {
  for (const [label, type] of [
    ['JPEG', 'image/jpeg'],
    ['GIF', 'image/gif'],
  ] as const) {
    test(`V ${label} file → added`, async ({ page }) => {
      await createPamphlet(page)
      await pasteFiles(page, [{ name: `pic.${label.toLowerCase()}`, type }])
      await expect(canvasElements(page)).toHaveCount(1)
    })
  }

  test('V several files, one image → the image is added', async ({ page }) => {
    await createPamphlet(page)
    await pasteFiles(page, [
      { name: 'notes.txt', type: 'text/plain' },
      { name: 'pic.png', type: 'image/png' },
    ])
    await expect(canvasElements(page)).toHaveCount(1)
  })

  for (const [label, file, message] of [
    ['SVG', { name: 'logo.svg', type: 'image/svg+xml' }, 'Unsupported image type'],
    ['larger than 10 MB', { name: 'big.png', type: 'image/png', size: 10 * 1024 * 1024 + 1 }, 'larger than 10 MB'],
  ] as const) {
    test(`I ${label} → rejected with a message`, async ({ page }) => {
      await createPamphlet(page)
      await pasteFiles(page, [file])
      await expect(page.getByTestId('toast').last()).toContainText(message)
      await expect(canvasElements(page)).toHaveCount(0)
    })
  }

  test('focus in a text field → normal text paste, no image added', async ({ page }) => {
    await createPamphlet(page)
    await page.getByTestId('add-text').click()
    await page.getByTestId('prop-text').focus()
    await pasteFiles(page, [{ name: 'pic.png', type: 'image/png' }])
    await expect(canvasElements(page)).toHaveCount(1)
  })

  test('no image and nothing copied → nothing happens', async ({ page }) => {
    await createPamphlet(page)
    await pasteFiles(page, [{ name: 'notes.txt', type: 'text/plain' }])
    await expect(canvasElements(page)).toHaveCount(0)
    await expect(page.getByTestId('undo')).toBeDisabled()
  })

  test('export dialog open → paste ignored', async ({ page }) => {
    await createPamphlet(page)
    await page.getByTestId('open-export').click()
    await expect(page.getByTestId('export-dialog')).toBeVisible()
    await pasteFiles(page, [{ name: 'pic.png', type: 'image/png' }])
    await page.keyboard.press('Escape')
    await expect(canvasElements(page)).toHaveCount(0)
  })
})
