import { expect, test } from '@playwright/test'
import { canvasElements, createPamphlet, download } from './helpers'

test.describe('REQ-TPL-01/03 gallery', () => {
  test('shows at least 15 built-in templates with name, category and fold type', async ({ page }) => {
    await page.goto('/#/templates')
    const cards = page.getByTestId('template-card')
    expect(await cards.count()).toBeGreaterThanOrEqual(15)
    await expect(cards.first().getByTestId('template-name')).not.toBeEmpty()
    await expect(cards.first().getByTestId('template-category')).not.toBeEmpty()
    await expect(cards.first().getByTestId('template-fold')).not.toBeEmpty()
    await expect(cards.first().getByTestId('panel-renderer')).toBeVisible()
  })

  for (const [cat, label] of [
    ['business', 'Business'],
    ['events', 'Events'],
    ['restaurant', 'Restaurant'],
    ['community', 'Community'],
    ['church', 'Church'],
  ] as const) {
    test(`filter category ${cat} shows ≥ 3 templates, all ${label}`, async ({ page }) => {
      await page.goto('/#/templates')
      await page.getByTestId(`filter-category-${cat}`).click()
      const badges = page.getByTestId('template-category')
      expect(await badges.count()).toBeGreaterThanOrEqual(3)
      for (const b of await badges.all()) await expect(b).toHaveText(label)
    })
  }

  test('filter by fold type; empty result shows a message', async ({ page }) => {
    await page.goto('/#/templates')
    await page.getByTestId('filter-fold').selectOption('trifold-z')
    for (const b of await page.getByTestId('template-fold').all()) await expect(b).toHaveText('Tri-fold (Z)')
    await page.getByTestId('filter-category-custom').click()
    await expect(page.getByTestId('templates-empty')).toBeVisible()
  })

  test('REQ-TPL-06 built-in templates have no delete button', async ({ page }) => {
    await page.goto('/#/templates')
    await expect(page.getByTestId('delete-template')).toHaveCount(0)
  })
})

test.describe('REQ-TPL-02/04 create from a template', () => {
  test('use template → fold type fixed, A3 chosen, content created', async ({ page }) => {
    await page.goto('/#/templates')
    await page.locator('[data-template-id=restaurant-menu-trifold]').getByTestId('use-template').click()
    await expect(page.getByTestId('new-name')).toHaveValue('Restaurant menu')
    await expect(page.getByTestId('template-fixed-note')).toBeVisible()
    await expect(page.getByTestId('fold-half')).toBeDisabled()
    await page.getByTestId('paper-A3').check()
    await page.getByTestId('create-pamphlet').click()
    await expect(page.getByTestId('doc-paper')).toHaveValue('A3')
    await expect(page.getByTestId('doc-format')).toHaveText('Tri-fold (letter)')
    expect(await canvasElements(page).count()).toBeGreaterThan(0)
    await expect(page.getByTestId('canvas')).toContainText('The Copper Pot')
  })

  for (const id of ['business-pricelist-flat', 'events-wedding-booklet', 'community-association-z', 'church-service-half', 'church-weekly-twoup', 'events-party-twoup']) {
    test(`${id} creates in A4 with content on the cover`, async ({ page }) => {
      await createPamphlet(page, { template: id, paper: 'A4' })
      expect(await canvasElements(page).count()).toBeGreaterThan(0)
    })
  }

  test('template chosen in the new-pamphlet form', async ({ page }) => {
    await page.goto('/#/new')
    await page.getByTestId('new-template').selectOption('church-confirmation-booklet')
    await expect(page.getByTestId('new-page-count')).toHaveValue('8')
    await expect(page.getByTestId('new-page-count')).toBeDisabled()
    await page.getByTestId('new-template').selectOption('')
    await expect(page.getByTestId('template-fixed-note')).toHaveCount(0)
  })
})

test.describe('REQ-TPL-05/06/07 custom templates', () => {
  test('save as template (name validated), use it, export, delete', async ({ page }) => {
    await createPamphlet(page, { name: 'Base', fold: 'trifold-z' })
    await page.getByTestId('add-text').click()
    await page.getByTestId('save-as-template').click()
    await page.getByTestId('save-template-dialog-input').fill(' ')
    await page.getByTestId('save-template-dialog-submit').click()
    await expect(page.getByTestId('save-template-dialog-error')).toBeVisible()
    await page.getByTestId('save-template-dialog-input').fill('My Z design')
    await page.getByTestId('save-template-dialog-submit').click()
    await expect(page.getByTestId('toast')).toContainText('My Z design')

    await page.goto('/#/templates')
    await page.getByTestId('filter-category-custom').click()
    const card = page.getByTestId('template-card')
    await expect(card).toHaveCount(1)
    await expect(card.getByTestId('template-name')).toHaveText('My Z design')

    const { d } = await download(page, () => card.getByTestId('export-template').click())
    expect(d.suggestedFilename()).toBe('My Z design.template.json')

    await card.getByTestId('use-template').click()
    await page.getByTestId('paper-A3').check()
    await page.getByTestId('create-pamphlet').click()
    await expect(page.getByTestId('doc-format')).toHaveText('Tri-fold (Z)')
    await expect(canvasElements(page)).toHaveCount(1)

    await page.goto('/#/templates')
    await page.getByTestId('filter-category-custom').click()
    await page.getByTestId('delete-template').click()
    await page.getByTestId('confirm-ok').click()
    await expect(page.getByTestId('templates-empty')).toBeVisible()
  })

  test('import a template file; invalid file is rejected', async ({ page }) => {
    await createPamphlet(page, { name: 'Base', fold: 'half' })
    await page.getByTestId('save-as-template').click()
    await page.getByTestId('save-template-dialog-input').fill('Shared')
    await page.getByTestId('save-template-dialog-submit').click()
    await page.goto('/#/templates')
    await page.getByTestId('filter-category-custom').click()
    const { bytes } = await download(page, () => page.getByTestId('export-template').click())
    await page.getByTestId('import-template').setInputFiles({ name: 't.json', mimeType: 'application/json', buffer: bytes })
    await expect(page.getByTestId('template-card')).toHaveCount(2)
    await page.getByTestId('import-template').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('nope') })
    await expect(page.getByTestId('toast').last()).toContainText('not valid JSON')
  })
})
