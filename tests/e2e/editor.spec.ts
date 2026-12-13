import { expect, test, type Page } from '@playwright/test'
import { canvasElements, clickElement, createPamphlet, propValue, setProp, waitSaved } from './helpers'

const PX_PER_MM = 96 / 25.4

async function zoomScale(page: Page) {
  return Number((await page.getByTestId('zoom-level').textContent())!.replace('%', '')) / 100
}

test.describe('REQ-EDT-01 panel navigation', () => {
  test('selecting a panel shows it and clears the selection', async ({ page }) => {
    await createPamphlet(page, { fold: 'half' })
    await page.getByTestId('add-text').click()
    await expect(page.getByTestId('selection-frame')).toBeVisible()
    await page.getByTestId('panel-tab-2').click()
    await expect(page.getByTestId('panel-tab-2')).toHaveAttribute('aria-current', 'true')
    await expect(canvasElements(page)).toHaveCount(0)
    await expect(page.getByTestId('properties-panel')).toContainText('Inside right')
    await page.getByTestId('panel-tab-0').click()
    await expect(canvasElements(page)).toHaveCount(1)
  })
})

test.describe('REQ-EDT-02/03 zoom and guides', () => {
  test('zoom steps and fit', async ({ page }) => {
    await createPamphlet(page)
    await page.getByTestId('zoom-in').click()
    const z1 = await zoomScale(page)
    await page.getByTestId('zoom-in').click()
    expect(await zoomScale(page)).toBeGreaterThan(z1)
    await page.getByTestId('zoom-out').click()
    expect(await zoomScale(page)).toBe(z1)
    await page.getByTestId('zoom-fit').click()
    await expect(page.getByTestId('zoom-fit')).toHaveAttribute('aria-pressed', 'true')
  })
  test('safe area on by default; grid off; both toggle', async ({ page }) => {
    await createPamphlet(page)
    await expect(page.getByTestId('safe-area')).toBeVisible()
    await expect(page.getByTestId('grid-overlay')).toHaveCount(0)
    await page.getByTestId('toggle-grid').check()
    await expect(page.getByTestId('grid-overlay')).toBeVisible()
    await page.getByTestId('toggle-safe').uncheck()
    await expect(page.getByTestId('safe-area')).toHaveCount(0)
  })
})

test.describe('REQ-EDT-05/06 select and move', () => {
  test('click selects, empty canvas and Escape deselect', async ({ page }) => {
    await createPamphlet(page)
    await page.getByTestId('add-rect').click()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('selection-frame')).toHaveCount(0)
    await clickElement(page)
    await expect(page.getByTestId('selection-frame')).toBeVisible()
    await page.getByTestId('canvas').click({ position: { x: 5, y: 5 } })
    await expect(page.getByTestId('no-selection')).toBeVisible()
  })

  test('drag moves the element by the pointer distance (in mm)', async ({ page }) => {
    await createPamphlet(page)
    await page.getByTestId('add-rect').click()
    await setProp(page, 'width', '20')
    await setProp(page, 'height', '20')
    await setProp(page, 'x', '40')
    await setProp(page, 'y', '40')
    const scale = await zoomScale(page)
    const box = (await page.getByTestId('selection-frame').boundingBox())!
    const sx = box.x + box.width / 2
    const sy = box.y + box.height / 2
    const dxMm = 20
    await page.mouse.move(sx, sy)
    await page.mouse.down()
    await page.mouse.move(sx + 10, sy, { steps: 2 })
    await page.mouse.move(sx + dxMm * PX_PER_MM * scale, sy + 30 * PX_PER_MM * scale, { steps: 5 })
    await page.mouse.up()
    expect(await propValue(page, 'x')).toBeCloseTo(60, 0)
    expect(await propValue(page, 'y')).toBeCloseTo(70, 0)
    // one gesture = one undo step
    await page.getByTestId('undo').click()
    expect(await propValue(page, 'x')).toBe(40)
  })

  test('drag near the panel edge snaps to it', async ({ page }) => {
    await createPamphlet(page)
    await page.getByTestId('add-rect').click()
    await setProp(page, 'width', '20')
    await setProp(page, 'x', '30')
    const scale = await zoomScale(page)
    const box = (await page.getByTestId('selection-frame').boundingBox())!
    const sx = box.x + box.width / 2
    const sy = box.y + box.height / 2
    await page.mouse.move(sx, sy)
    await page.mouse.down()
    await page.mouse.move(sx - 28.8 * PX_PER_MM * scale, sy, { steps: 6 }) // x ≈ 1.2 → snaps to 0
    await page.mouse.up()
    expect(await propValue(page, 'x')).toBe(0)
  })

  test('arrow keys nudge 1 mm, Shift+arrow 10 mm', async ({ page }) => {
    await createPamphlet(page)
    await page.getByTestId('add-rect').click()
    await setProp(page, 'x', '40')
    await clickElement(page)
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Shift+ArrowRight')
    expect(await propValue(page, 'x')).toBe(51)
  })

  test('REQ-EDT-16 keys typed in an input do not move or delete elements', async ({ page }) => {
    await createPamphlet(page)
    await page.getByTestId('add-text').click()
    await page.getByTestId('prop-text').fill('abc')
    await page.getByTestId('prop-text').press('Backspace')
    await page.getByTestId('prop-text').press('ArrowLeft')
    await expect(canvasElements(page)).toHaveCount(1)
  })
})

test.describe('REQ-EDT-07/08 resize and rotate', () => {
  test('resize handle (se) grows the element; below minimum clamps to 2 mm', async ({ page }) => {
    await createPamphlet(page)
    await page.getByTestId('add-rect').click()
    await setProp(page, 'width', '30')
    await setProp(page, 'height', '30')
    const scale = await zoomScale(page)
    const h = (await page.getByTestId('handle-se').boundingBox())!
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2)
    await page.mouse.down()
    await page.mouse.move(h.x + h.width / 2 + 10 * PX_PER_MM * scale, h.y + h.height / 2 + 5 * PX_PER_MM * scale, { steps: 5 })
    await page.mouse.up()
    expect(await propValue(page, 'width')).toBeCloseTo(40, 0)
    expect(await propValue(page, 'height')).toBeCloseTo(35, 0)
    const h2 = (await page.getByTestId('handle-se').boundingBox())!
    await page.mouse.move(h2.x + 2, h2.y + 2)
    await page.mouse.down()
    await page.mouse.move(h2.x - 300, h2.y - 300, { steps: 5 })
    await page.mouse.up()
    expect(await propValue(page, 'width')).toBe(2)
    expect(await propValue(page, 'height')).toBe(2)
  })

  test('rotation field normalises (−90 → 270) and the handle rotates', async ({ page }) => {
    await createPamphlet(page)
    await page.getByTestId('add-rect').click()
    await setProp(page, 'rotation', '-90')
    expect(await propValue(page, 'rotation')).toBe(270)
    await setProp(page, 'rotation', '0')
    const r = (await page.getByTestId('handle-rotate').boundingBox())!
    const f = (await page.getByTestId('selection-frame').boundingBox())!
    await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2)
    await page.mouse.down()
    await page.mouse.move(f.x + f.width + 200, f.y + f.height / 2, { steps: 6 }) // pointer to the right → ~90°
    await page.keyboard.down('Shift')
    await page.mouse.move(f.x + f.width + 201, f.y + f.height / 2, { steps: 1 })
    await page.mouse.up()
    await page.keyboard.up('Shift')
    expect(await propValue(page, 'rotation')).toBe(90)
  })
})

test.describe('REQ-EDT-09/10/11 commands', () => {
  test('layer order changes the stacking order on the canvas', async ({ page }) => {
    await createPamphlet(page)
    await page.getByTestId('add-rect').click()
    await page.getByTestId('add-ellipse').click()
    await expect(canvasElements(page).nth(1)).toHaveAttribute('data-element-type', 'ellipse')
    await page.getByTestId('cmd-back').click()
    await expect(canvasElements(page).nth(0)).toHaveAttribute('data-element-type', 'ellipse')
    await page.getByTestId('cmd-forward').click()
    await expect(canvasElements(page).nth(1)).toHaveAttribute('data-element-type', 'ellipse')
  })

  test('delete button and Delete key; duplicate (Ctrl+D) offsets by 5 mm', async ({ page }) => {
    await createPamphlet(page)
    await page.getByTestId('add-rect').click()
    await setProp(page, 'x', '20')
    await clickElement(page)
    await page.keyboard.press('ControlOrMeta+d')
    await expect(canvasElements(page)).toHaveCount(2)
    expect(await propValue(page, 'x')).toBe(25)
    await page.getByTestId('cmd-delete').click()
    await expect(canvasElements(page)).toHaveCount(1)
    await clickElement(page)
    await page.keyboard.press('Delete')
    await expect(canvasElements(page)).toHaveCount(0)
  })

  test('copy on one panel, paste on another keeps the position', async ({ page }) => {
    await createPamphlet(page, { fold: 'half' })
    await page.getByTestId('add-text').click()
    await setProp(page, 'x', '33')
    await clickElement(page)
    await page.keyboard.press('ControlOrMeta+c')
    await page.getByTestId('panel-tab-3').click()
    await page.getByTestId('canvas').click({ position: { x: 5, y: 5 } })
    await page.keyboard.press('ControlOrMeta+v')
    await expect(canvasElements(page)).toHaveCount(1)
    expect(await propValue(page, 'x')).toBe(33)
  })

  test('locked element: fields disabled, cannot be deleted, can be unlocked', async ({ page }) => {
    await createPamphlet(page)
    await page.getByTestId('add-rect').click()
    await page.getByTestId('prop-locked').check()
    await expect(page.getByTestId('prop-x')).toBeDisabled()
    await expect(page.getByTestId('cmd-delete')).toBeDisabled()
    await expect(page.getByTestId('handle-se')).toHaveCount(0)
    await clickElement(page)
    await page.keyboard.press('Delete')
    await expect(canvasElements(page)).toHaveCount(1)
    await page.getByTestId('prop-locked').uncheck()
    await expect(page.getByTestId('prop-x')).toBeEnabled()
  })
})

test.describe('REQ-EDT-12 undo/redo', () => {
  test('toolbar and keyboard undo/redo; new change clears redo', async ({ page }) => {
    await createPamphlet(page)
    await expect(page.getByTestId('undo')).toBeDisabled()
    await page.getByTestId('add-text').click()
    await page.getByTestId('add-rect').click()
    await expect(canvasElements(page)).toHaveCount(2)
    await page.getByTestId('undo').click()
    await expect(canvasElements(page)).toHaveCount(1)
    await page.getByTestId('canvas').click({ position: { x: 5, y: 5 } })
    await page.keyboard.press('ControlOrMeta+z')
    await expect(canvasElements(page)).toHaveCount(0)
    await page.keyboard.press('ControlOrMeta+Shift+z')
    await expect(canvasElements(page)).toHaveCount(1)
    await page.getByTestId('add-ellipse').click()
    await expect(page.getByTestId('redo')).toBeDisabled()
  })
})

test.describe('REQ-EDT-13/14 properties and warnings', () => {
  test('invalid input shows an error and leaves the value unchanged', async ({ page }) => {
    await createPamphlet(page)
    await page.getByTestId('add-rect').click()
    const w = await propValue(page, 'width')
    await setProp(page, 'width', '1.99')
    await expect(page.getByTestId('prop-width-error')).toContainText('2')
    await setProp(page, 'width', 'abc')
    await expect(page.getByTestId('prop-width-error')).toHaveText('Enter a number.')
    await page.getByTestId('canvas').click({ position: { x: 5, y: 5 } })
    await clickElement(page)
    expect(await propValue(page, 'width')).toBe(w)
  })

  test('margin warning classes: inside → none, crossing margin, crossing edge', async ({ page }) => {
    await createPamphlet(page)
    await page.getByTestId('add-rect').click()
    await setProp(page, 'width', '20')
    await setProp(page, 'height', '20')
    await setProp(page, 'x', '10')
    await expect(page.getByTestId('margin-warning')).toHaveCount(0)
    await setProp(page, 'x', '3')
    await expect(page.getByTestId('margin-warning')).toContainText('safe margin')
    await setProp(page, 'x', '-5')
    await expect(page.getByTestId('margin-warning')).toContainText('edge')
    await setProp(page, 'x', '-500')
    expect(await propValue(page, 'x')).toBe(-15) // clamped: 5 mm stays visible
  })

  test('REQ-EDT-15 panel background colour', async ({ page }) => {
    await createPamphlet(page)
    await setProp(page, 'panel-background', '#ff0000')
    await expect(page.getByTestId('canvas').getByTestId('panel-renderer')).toHaveCSS('background-color', 'rgb(255, 0, 0)')
    await setProp(page, 'panel-background', 'blue')
    await expect(page.getByTestId('prop-panel-background-error')).toBeVisible()
  })
})

test.describe('REQ-FMT-04/05/06 document-level changes', () => {
  test('changing paper size scales content', async ({ page }) => {
    await createPamphlet(page, { paper: 'A4' })
    await page.getByTestId('add-rect').click()
    await setProp(page, 'x', '10')
    await page.getByTestId('doc-paper').selectOption('A3')
    await clickElement(page)
    expect(await propValue(page, 'x')).toBeCloseTo(14.14, 1)
  })

  test('fold type is shown but cannot be changed', async ({ page }) => {
    await createPamphlet(page, { fold: 'trifold-z' })
    await expect(page.getByTestId('doc-format')).toHaveText('Tri-fold (Z)')
    await expect(page.locator('[data-testid=doc-format] select, select[data-testid=doc-fold]')).toHaveCount(0)
  })

  test('booklet page count: increase, invalid value, decrease with content asks', async ({ page }) => {
    await createPamphlet(page, { fold: 'booklet', pages: 8 })
    await page.getByTestId('page-count').fill('12')
    await page.getByTestId('apply-page-count').click()
    await expect(page.locator('[data-testid^=panel-tab-]')).toHaveCount(12)
    await expect(page.locator('[data-testid^=panel-tab-] .label').last()).toHaveText('Back')
    await page.getByTestId('page-count').fill('10')
    await page.getByTestId('apply-page-count').click()
    await expect(page.getByTestId('page-count-error')).toContainText('multiple of 4')
    await page.getByTestId('panel-tab-9').click()
    await page.getByTestId('add-text').click()
    await page.getByTestId('page-count').fill('8')
    await page.getByTestId('apply-page-count').click()
    await page.getByTestId('confirm-cancel').click()
    await expect(page.locator('[data-testid^=panel-tab-]')).toHaveCount(12)
    await page.getByTestId('apply-page-count').click()
    await page.getByTestId('confirm-ok').click()
    await expect(page.locator('[data-testid^=panel-tab-]')).toHaveCount(8)
  })

  test('rename in the editor; empty name rejected', async ({ page }) => {
    await createPamphlet(page, { name: 'Before' })
    await page.getByTestId('doc-name').fill('')
    await page.getByTestId('doc-name').press('Enter')
    await expect(page.getByTestId('doc-name-error')).toBeVisible()
    await page.getByTestId('doc-name').fill('After')
    await page.getByTestId('doc-name').press('Enter')
    await waitSaved(page)
    await page.getByTestId('back-to-library').click()
    await expect(page.getByTestId('pamphlet-name')).toHaveText('After')
  })
})

test.describe('REQ-PER-01/02 auto-save', () => {
  test('editor changes are saved and survive a reload', async ({ page }) => {
    await createPamphlet(page)
    await page.getByTestId('add-text').click()
    await page.getByTestId('prop-text').fill('Persist me')
    await page.getByTestId('prop-text').blur()
    await waitSaved(page)
    await page.reload()
    await expect(canvasElements(page)).toHaveCount(1)
    await expect(canvasElements(page).first()).toContainText('Persist me')
  })

  test('unknown pamphlet id shows not found', async ({ page }) => {
    await page.goto('/#/edit/does-not-exist')
    await expect(page.getByText('Pamphlet not found')).toBeVisible()
  })
})
