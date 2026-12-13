import { expect, test } from '@playwright/test'
import { createPamphlet, download } from './helpers'

test.describe('REQ-LIB-08/09 pamphlet file export and import (ECP 2.9)', () => {
  test('V exported file can be imported again as a new pamphlet', async ({ page }) => {
    await createPamphlet(page, { name: 'Round trip', fold: 'booklet', pages: 12 })
    await page.getByTestId('add-text').click()
    await page.goto('/')
    const { d, bytes } = await download(page, () => page.getByTestId('card-export').click())
    expect(d.suggestedFilename()).toBe('Round trip.pamphlet.json')
    const json = JSON.parse(bytes.toString('utf8'))
    expect(json).toMatchObject({ kind: 'pamphlet-builder/pamphlet', schemaVersion: 1 })
    await page.getByTestId('import-pamphlet').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: bytes })
    await expect(page.getByTestId('toast').last()).toContainText('Imported')
    await expect(page.getByTestId('pamphlet-card')).toHaveCount(2)
    const ids = await page.getByTestId('pamphlet-card').evaluateAll((els) => els.map((e) => e.getAttribute('data-pamphlet-id')))
    expect(new Set(ids).size).toBe(2)
  })

  test('export from the editor', async ({ page }) => {
    await createPamphlet(page, { name: 'From editor' })
    const { d } = await download(page, () => page.getByTestId('export-json').click())
    expect(d.suggestedFilename()).toBe('From editor.pamphlet.json')
  })

  const invalid: Array<[string, string, string]> = [
    ['not JSON', 'hello', 'not valid JSON'],
    ['wrong kind', JSON.stringify({ kind: 'something-else' }), 'not a Pamphlet Builder file'],
    ['newer version', JSON.stringify({ kind: 'pamphlet-builder/pamphlet', schemaVersion: 99, pamphlet: {} }), 'newer version'],
    [
      'invalid content',
      JSON.stringify({ kind: 'pamphlet-builder/pamphlet', schemaVersion: 1, pamphlet: { name: 'x', paperSize: 'A5', foldType: 'half', orientation: 'portrait', panels: [] } }),
      'invalid or damaged',
    ],
  ]
  for (const [name, content, msg] of invalid) {
    test(`I ${name} is rejected with a message`, async ({ page }) => {
      await page.goto('/')
      await page.getByTestId('import-pamphlet').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(content) })
      await expect(page.getByTestId('toast')).toContainText(msg)
      await expect(page.getByTestId('library-empty')).toBeVisible()
    })
  }
})
