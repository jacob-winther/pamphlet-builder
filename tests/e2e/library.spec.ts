import { expect, test } from '@playwright/test'
import { createPamphlet } from './helpers'

test.describe('REQ-LIB-01 library', () => {
  test('empty state on first visit', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('library-empty')).toBeVisible()
  })

  test('lists pamphlets newest first with paper, fold and panel count', async ({ page }) => {
    await createPamphlet(page, { name: 'First', fold: 'flat' })
    await createPamphlet(page, { name: 'Second', fold: 'trifold-z', paper: 'A3' })
    await page.goto('/')
    await expect(page.getByTestId('pamphlet-name')).toHaveText(['Second', 'First'])
    await expect(page.getByTestId('pamphlet-meta').first()).toContainText('A3 · Tri-fold (Z) · 6 panels')
  })
})

test.describe('REQ-LIB-02/03 create: name equivalence classes', () => {
  test('I1 empty name shows error and blocks creation', async ({ page }) => {
    await page.goto('/#/new')
    await page.getByTestId('create-pamphlet').click()
    await expect(page.getByTestId('new-name-error')).toHaveText('Please enter a name.')
    await expect(page).toHaveURL(/#\/new/)
  })
  test('I2 whitespace only is rejected', async ({ page }) => {
    await page.goto('/#/new')
    await page.getByTestId('new-name').fill('    ')
    await page.getByTestId('create-pamphlet').click()
    await expect(page.getByTestId('new-name-error')).toBeVisible()
  })
  test('I3 101 characters is rejected; V1 100 characters is accepted', async ({ page }) => {
    await page.goto('/#/new')
    await page.getByTestId('new-name').fill('x'.repeat(101))
    await expect(page.getByTestId('new-name-error')).toContainText('100')
    await page.getByTestId('new-name').fill('x'.repeat(100))
    await expect(page.getByTestId('new-name-error')).toHaveCount(0)
    await page.getByTestId('create-pamphlet').click()
    await expect(page.getByTestId('editor')).toBeVisible()
  })
  test('V2 surrounding whitespace is trimmed', async ({ page }) => {
    await createPamphlet(page, { name: '   Concert   ' })
    await expect(page.getByTestId('doc-name')).toHaveValue('Concert')
  })
})

test.describe('REQ-LIB-02 / REQ-FMT-02/03 create every fold type', () => {
  const cases = [
    { fold: 'flat', paper: 'A4', labels: ['Front', 'Back'] },
    { fold: 'half', paper: 'A3', labels: ['Cover', 'Inside left', 'Inside right', 'Back'] },
    { fold: 'trifold-letter', paper: 'A4', labels: ['Cover', 'Inside flap', 'Inside left', 'Inside middle', 'Inside right', 'Back'] },
    { fold: 'trifold-z', paper: 'A3', labels: ['Cover', 'Panel 2', 'Panel 3', 'Panel 4', 'Panel 5', 'Back'] },
    { fold: 'booklet', paper: 'A4', labels: ['Cover', 'Page 2', 'Page 3', 'Page 4', 'Page 5', 'Page 6', 'Page 7', 'Back'] },
  ] as const
  for (const c of cases) {
    test(`${c.fold} ${c.paper} has ${c.labels.length} named panels`, async ({ page }) => {
      await createPamphlet(page, { fold: c.fold, paper: c.paper })
      await expect(page.locator('[data-testid^=panel-tab-] .label')).toHaveText([...c.labels])
      await expect(page.getByTestId('doc-paper')).toHaveValue(c.paper)
    })
  }

  test('flat landscape: the panel is wider than tall', async ({ page }) => {
    await createPamphlet(page, { fold: 'flat', orientation: 'landscape' })
    const box = await page.getByTestId('canvas').getByTestId('panel-renderer').boundingBox()
    expect(box!.width).toBeGreaterThan(box!.height)
  })

  test('orientation choice is shown only for flat', async ({ page }) => {
    await page.goto('/#/new')
    await page.getByTestId('fold-flat').check({ force: true })
    await expect(page.getByTestId('orientation-landscape')).toBeVisible()
    await page.getByTestId('fold-half').check({ force: true })
    await expect(page.getByTestId('orientation-landscape')).toHaveCount(0)
  })
})

test.describe('REQ-LIB-04 booklet page count (ECP 2.3)', () => {
  for (const [n, msg] of [
    [4, 'between 8 and 64'],
    [68, 'between 8 and 64'],
    [10, 'multiple of 4'],
  ] as const) {
    test(`I ${n} is rejected`, async ({ page }) => {
      await page.goto('/#/new')
      await page.getByTestId('new-name').fill('Booklet')
      await page.getByTestId('fold-booklet').check({ force: true })
      await page.getByTestId('new-page-count').fill(String(n))
      await page.getByTestId('create-pamphlet').click()
      await expect(page.getByTestId('new-page-count-error')).toContainText(msg)
      await expect(page).toHaveURL(/#\/new/)
    })
  }
  for (const n of [8, 64]) {
    test(`V ${n} (boundary) creates ${n} pages`, async ({ page }) => {
      await createPamphlet(page, { fold: 'booklet', pages: n })
      await expect(page.locator('[data-testid^=panel-tab-]')).toHaveCount(n)
    })
  }
})

test.describe('REQ-LIB-05/06/07 card actions', () => {
  test.beforeEach(async ({ page }) => {
    await createPamphlet(page, { name: 'Original', fold: 'half' })
    await page.goto('/')
  })

  test('rename: invalid then valid', async ({ page }) => {
    await page.getByTestId('card-rename').click()
    await page.getByTestId('rename-input').fill('')
    await page.getByTestId('rename-save').click()
    await expect(page.getByTestId('rename-error')).toBeVisible()
    await page.getByTestId('rename-input').fill('Renamed')
    await page.getByTestId('rename-save').click()
    await expect(page.getByTestId('pamphlet-name')).toHaveText('Renamed')
  })

  test('duplicate creates "Copy of …"', async ({ page }) => {
    await page.getByTestId('card-duplicate').click()
    await expect(page.getByTestId('pamphlet-name')).toHaveText(['Copy of Original', 'Original'])
  })

  test('delete: cancel keeps, confirm removes', async ({ page }) => {
    await page.getByTestId('card-delete').click()
    await page.getByTestId('confirm-cancel').click()
    await expect(page.getByTestId('pamphlet-card')).toHaveCount(1)
    await page.getByTestId('card-delete').click()
    await expect(page.getByTestId('confirm-dialog')).toContainText('Original')
    await page.getByTestId('confirm-ok').click()
    await expect(page.getByTestId('library-empty')).toBeVisible()
  })

  test('REQ-PER-01 pamphlets survive a reload', async ({ page }) => {
    await page.reload()
    await expect(page.getByTestId('pamphlet-name')).toHaveText('Original')
  })

  test('open navigates to the editor', async ({ page }) => {
    await page.getByTestId('card-open').click()
    await expect(page.getByTestId('doc-name')).toHaveValue('Original')
  })
})
