import { expect, test } from '@playwright/test'
import { createPamphlet } from './helpers'

test.describe('REQ-I18N-02 browser language', () => {
  test.use({ locale: 'da-DK' })
  test('Danish browser → Danish UI on first visit', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('nav-library')).toHaveText('Mine foldere')
    await expect(page.getByTestId('language')).toHaveValue('da')
  })
})

test.describe('REQ-I18N-01/03 language switch', () => {
  test('English browser → English; switching to Danish persists across reloads', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('nav-templates')).toHaveText('Templates')
    await page.getByTestId('language').selectOption('da')
    await expect(page.getByTestId('nav-templates')).toHaveText('Skabeloner')
    await page.reload()
    await expect(page.getByTestId('nav-templates')).toHaveText('Skabeloner')
    await page.getByTestId('language').selectOption('en')
    await expect(page.getByTestId('nav-templates')).toHaveText('Templates')
  })

  test('validation messages are translated', async ({ page }) => {
    await page.goto('/')
    await page.getByTestId('language').selectOption('da')
    await page.goto('/#/new')
    await page.getByTestId('create-pamphlet').click()
    await expect(page.getByTestId('new-name-error')).toHaveText('Indtast et navn.')
  })
})

test.describe('REQ-I18N-04 template text language', () => {
  test('created in Danish → Danish placeholders; switching language does not translate content', async ({ page }) => {
    await page.goto('/')
    await page.getByTestId('language').selectOption('da')
    await createPamphlet(page, { template: 'church-service-half' })
    await expect(page.getByTestId('new-name')).toHaveCount(0)
    await expect(page.getByTestId('canvas')).toContainText('Vor Frue Kirke')
    await page.getByTestId('language').selectOption('en')
    await expect(page.getByTestId('canvas')).toContainText('Vor Frue Kirke')
    await expect(page.locator('[data-testid^=panel-tab-] .label').first()).toHaveText('Cover')
  })
})
