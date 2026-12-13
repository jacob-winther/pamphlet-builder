import { describe, expect, test, vi } from 'vitest'
import { createBlankPamphlet, createElement } from '@/domain/factory'
import { serializeTemplate } from '@/domain/schema'
import * as files from '@/services/files'
import { repository } from '@/services/repository'
import { useNotificationsStore } from '@/stores/notifications'
import { useSettingsStore } from '@/stores/settings'
import { useTemplatesStore } from '@/stores/templates'
import { templateFromPamphlet } from '@/templates'
import { autoConfirm, file } from '../helpers'

const pamphlet = () => {
  const p = createBlankPamphlet({ name: 'Mine', paperSize: 'A4', foldType: 'trifold-z' })
  p.panels[0].elements.push(createElement('rect', { width: 99, height: 210 }))
  return p
}

describe('REQ-TPL-03 gallery and filters', () => {
  test('lists built-ins in the UI language', () => {
    const t = useTemplatesStore()
    expect(t.all.find((x) => x.id === 'church-service-half')?.name).toBe('Order of service')
    useSettingsStore().setLocale('da')
    expect(t.all.find((x) => x.id === 'church-service-half')?.name).toBe('Gudstjenesteprogram')
  })
  test('filter by category and fold type', () => {
    const t = useTemplatesStore()
    t.setFilters({ category: 'church' })
    expect(t.filtered.length).toBeGreaterThanOrEqual(3)
    expect(t.filtered.every((x) => x.category === 'church')).toBe(true)
    t.setFilters({ fold: 'booklet' })
    expect(t.filtered.map((x) => x.id)).toEqual(['church-confirmation-booklet'])
    t.setFilters({ category: 'custom', fold: 'all' })
    expect(t.filtered).toHaveLength(0)
  })
  test('cards include a cover preview', () => {
    const t = useTemplatesStore()
    const c = t.filteredCards[0]
    expect(c.preview.elements.length).toBeGreaterThan(0)
    expect(c.previewSize.width).toBeGreaterThan(0)
  })
})

describe('REQ-TPL-05 save as custom template', () => {
  test('V saves to storage and appears under My templates', async () => {
    const t = useTemplatesStore()
    t.openSaveDialog('Mine')
    t.setSaveName(' My design ')
    expect(await t.commitSaveDialog(pamphlet())).toBe(true)
    expect(t.saveDialog).toBeNull()
    t.setFilters({ category: 'custom' })
    expect(t.filtered.map((x) => x.name)).toEqual(['My design'])
    expect(await repository.listTemplates()).toHaveLength(1)
  })
  test('I empty name keeps dialog open with error', async () => {
    const t = useTemplatesStore()
    t.openSaveDialog('')
    expect(await t.commitSaveDialog(pamphlet())).toBe(false)
    expect(t.saveDialog?.error).toMatchObject({ error: 'validation.nameRequired' })
  })
  test('REQ-TPL-04/08 instantiate custom template in another paper size', async () => {
    const t = useTemplatesStore()
    await t.saveFromPamphlet(pamphlet(), 'Z')
    const p = t.instantiate(t.custom[0].id, { name: 'New', paperSize: 'A3' })!
    expect(p).toMatchObject({ foldType: 'trifold-z', paperSize: 'A3', name: 'New' })
    expect(p.panels[0].elements[0].width).toBeCloseTo(pamphlet().panels[0].elements[0].width * (297 / 210), 1)
  })
  test('instantiate unknown id → null', () => expect(useTemplatesStore().instantiate('x', { name: 'a', paperSize: 'A4' })).toBeNull())
})

describe('REQ-TPL-06 delete', () => {
  test('built-in cannot be deleted', async () => {
    const t = useTemplatesStore()
    expect(await t.remove('church-service-half')).toBe(false)
    expect(useNotificationsStore().items.at(-1)?.key).toBe('notify.builtInDelete')
  })
  test('custom: cancel keeps, confirm deletes', async () => {
    const t = useTemplatesStore()
    await t.saveFromPamphlet(pamphlet(), 'Mine')
    const id = t.custom[0].id
    const spy = autoConfirm(false)
    expect(await t.remove(id)).toBe(false)
    expect(t.custom).toHaveLength(1)
    spy.mockResolvedValue(true)
    expect(await t.remove(id)).toBe(true)
    expect(t.custom).toHaveLength(0)
    expect(await repository.listTemplates()).toHaveLength(0)
  })
})

describe('REQ-TPL-07 export / import', () => {
  test('export downloads .template.json; import adds a copy', async () => {
    const t = useTemplatesStore()
    const spy = vi.spyOn(files, 'downloadText').mockImplementation(() => {})
    await t.saveFromPamphlet(pamphlet(), 'Shared')
    t.exportTemplate(t.custom[0].id)
    expect(spy.mock.calls[0][1]).toBe('Shared.template.json')
    const id = await t.importFile(file('t.json', 'application/json', spy.mock.calls[0][0]))
    expect(id).toBeTruthy()
    expect(t.custom).toHaveLength(2)
  })
  test('I invalid template file → error', async () => {
    const t = useTemplatesStore()
    expect(await t.importFile(file('t.json', 'application/json', '{"kind":"pamphlet-builder/template","schemaVersion":1,"template":{"name":""}}'))).toBeNull()
    expect(useNotificationsStore().items.at(-1)?.key).toBe('import.errors.invalidContent')
  })
  test('V file created by serializeTemplate', async () => {
    const text = serializeTemplate(templateFromPamphlet(pamphlet(), 'X'))
    expect(await useTemplatesStore().importFile(file('t.json', 'application/json', text))).toBeTruthy()
  })
})
