import { describe, expect, test, vi } from 'vitest'
import { createBlankPamphlet } from '@/domain/factory'
import { serializePamphlet } from '@/domain/schema'
import { repository } from '@/services/repository'
import * as files from '@/services/files'
import { useLibraryStore } from '@/stores/library'
import { useNotificationsStore } from '@/stores/notifications'
import { autoConfirm, file } from '../helpers'

describe('REQ-LIB-02/03/04 create from draft', () => {
  test('V blank half-fold A4 is created and persisted', async () => {
    const lib = useLibraryStore()
    lib.updateDraft({ name: '  Concert ', foldType: 'half', paperSize: 'A3' })
    const id = await lib.createFromDraft()
    expect(id).toBeTruthy()
    const p = lib.byId(id!)!
    expect(p).toMatchObject({ name: 'Concert', paperSize: 'A3', foldType: 'half' })
    expect((await repository.listPamphlets()).map((x) => x.id)).toContain(id)
  })
  test('I empty name blocks creation and is marked touched', async () => {
    const lib = useLibraryStore()
    expect(await lib.createFromDraft()).toBeNull()
    expect(lib.draftTouched.name).toBe(true)
    expect(lib.draftNameValidation).toEqual({ valid: false, error: 'validation.nameRequired' })
    expect(lib.pamphlets).toHaveLength(0)
  })
  test.each([
    [4, false],
    [8, true],
    [10, false],
    [64, true],
    [68, false],
    [NaN, false],
  ])('booklet page count %s → created: %s', async (n, ok) => {
    const lib = useLibraryStore()
    lib.updateDraft({ name: 'B', foldType: 'booklet', pageCount: n })
    const id = await lib.createFromDraft()
    expect(!!id).toBe(ok)
    if (ok) expect(lib.byId(id!)!.panels).toHaveLength(n)
  })
  test('page count is ignored for non-booklets', async () => {
    const lib = useLibraryStore()
    lib.updateDraft({ name: 'B', foldType: 'half', pageCount: 3 })
    expect(lib.draftValid).toBe(true)
  })
  test('orientation is reset to portrait for folded formats', () => {
    const lib = useLibraryStore()
    lib.updateDraft({ foldType: 'flat', orientation: 'landscape' })
    expect(lib.draft.orientation).toBe('landscape')
    lib.updateDraft({ foldType: 'half' })
    expect(lib.draft.orientation).toBe('portrait')
  })
  test('REQ-TPL-04 template fixes fold type, orientation and page count and pre-fills the name', async () => {
    const lib = useLibraryStore()
    lib.resetDraft('events-wedding-booklet')
    expect(lib.draft).toMatchObject({ foldType: 'booklet', pageCount: 8, name: 'Wedding programme' })
    lib.updateDraft({ foldType: 'flat', pageCount: 20 })
    expect(lib.draft).toMatchObject({ foldType: 'booklet', pageCount: 8 })
    lib.updateDraft({ paperSize: 'A3' })
    const id = await lib.createFromDraft()
    expect(lib.byId(id!)!).toMatchObject({ paperSize: 'A3', foldType: 'booklet' })
    expect(lib.byId(id!)!.panels[0].elements.length).toBeGreaterThan(0)
  })
  test('unknown template id falls back to blank', () => {
    const lib = useLibraryStore()
    lib.updateDraft({ templateId: 'nope' })
    expect(lib.draft.templateId).toBeNull()
  })
})

describe('REQ-LIB-01 sorting', () => {
  test('newest change first', async () => {
    const lib = useLibraryStore()
    const a = { ...createBlankPamphlet({ name: 'a', paperSize: 'A4', foldType: 'flat' }), updatedAt: 1 }
    const b = { ...createBlankPamphlet({ name: 'b', paperSize: 'A4', foldType: 'flat' }), updatedAt: 3 }
    const c = { ...createBlankPamphlet({ name: 'c', paperSize: 'A4', foldType: 'flat' }), updatedAt: 2 }
    for (const p of [a, b, c]) await lib.save(p)
    expect(lib.sorted.map((p) => p.name)).toEqual(['b', 'c', 'a'])
  })
})

describe('REQ-LIB-05 rename', () => {
  test('V rename trims and persists; I empty keeps old name with error', async () => {
    const lib = useLibraryStore()
    const p = createBlankPamphlet({ name: 'Old', paperSize: 'A4', foldType: 'flat' })
    await lib.save(p)
    lib.startRename(p.id)
    lib.setRenameText('  ')
    expect(await lib.commitRename()).toBe(false)
    expect(lib.renaming?.error).toMatchObject({ error: 'validation.nameRequired' })
    expect(lib.byId(p.id)!.name).toBe('Old')
    lib.setRenameText(' New ')
    expect(await lib.commitRename()).toBe(true)
    expect(lib.byId(p.id)!.name).toBe('New')
    expect(lib.renaming).toBeNull()
  })
  test('I 101 chars', async () => {
    const lib = useLibraryStore()
    const p = createBlankPamphlet({ name: 'Old', paperSize: 'A4', foldType: 'flat' })
    await lib.save(p)
    expect((await lib.rename(p.id, 'x'.repeat(101))).valid).toBe(false)
  })
})

describe('REQ-LIB-06 duplicate', () => {
  test('copy is named "Copy of …" with new ids', async () => {
    const lib = useLibraryStore()
    const p = createBlankPamphlet({ name: 'Flyer', paperSize: 'A4', foldType: 'half' })
    await lib.save(p)
    const id = await lib.duplicate(p.id)
    const copy = lib.byId(id!)!
    expect(copy.name).toBe('Copy of Flyer')
    expect(copy.panels[0].id).not.toBe(p.panels[0].id)
    expect(lib.pamphlets).toHaveLength(2)
  })
})

describe('REQ-LIB-07 delete with confirmation', () => {
  test('confirm deletes from memory and storage', async () => {
    const lib = useLibraryStore()
    const p = createBlankPamphlet({ name: 'x', paperSize: 'A4', foldType: 'flat' })
    await lib.save(p)
    autoConfirm(true)
    expect(await lib.remove(p.id)).toBe(true)
    expect(lib.pamphlets).toHaveLength(0)
    expect(await repository.listPamphlets()).toHaveLength(0)
  })
  test('cancel keeps it', async () => {
    const lib = useLibraryStore()
    const p = createBlankPamphlet({ name: 'x', paperSize: 'A4', foldType: 'flat' })
    await lib.save(p)
    autoConfirm(false)
    expect(await lib.remove(p.id)).toBe(false)
    expect(lib.pamphlets).toHaveLength(1)
  })
})

describe('REQ-LIB-08/09 export and import', () => {
  test('export downloads <name>.pamphlet.json', async () => {
    const lib = useLibraryStore()
    const spy = vi.spyOn(files, 'downloadText').mockImplementation(() => {})
    const p = createBlankPamphlet({ name: 'My/Flyer', paperSize: 'A4', foldType: 'flat' })
    await lib.save(p)
    lib.exportFile(p.id)
    expect(spy).toHaveBeenCalledWith(expect.stringContaining('"kind": "pamphlet-builder/pamphlet"'), 'My_Flyer.pamphlet.json')
  })
  test('V import adds a pamphlet with a new id', async () => {
    const lib = useLibraryStore()
    const p = createBlankPamphlet({ name: 'Imported', paperSize: 'A4', foldType: 'half' })
    const id = await lib.importFile(file('a.json', 'application/json', serializePamphlet(p)))
    expect(id).not.toBe(p.id)
    expect(lib.byId(id!)!.name).toBe('Imported')
  })
  test.each([
    ['not json', 'import.errors.invalidJson'],
    ['{"kind":"x"}', 'import.errors.wrongKind'],
    ['{"kind":"pamphlet-builder/pamphlet","schemaVersion":42,"pamphlet":{}}', 'import.errors.newerVersion'],
  ])('I %s → %s notification', async (content, key) => {
    const lib = useLibraryStore()
    expect(await lib.importFile(file('a.json', 'application/json', content))).toBeNull()
    expect(useNotificationsStore().items.at(-1)).toMatchObject({ kind: 'error', key })
    expect(lib.pamphlets).toHaveLength(0)
  })
})

describe('REQ-PER-01 persistence', () => {
  test('a fresh store loads what was saved', async () => {
    const p = createBlankPamphlet({ name: 'Persist', paperSize: 'A4', foldType: 'flat' })
    await useLibraryStore().save(p)
    const { createPinia, setActivePinia } = await import('pinia')
    setActivePinia(createPinia())
    const lib = useLibraryStore()
    await lib.load()
    expect(lib.byId(p.id)?.name).toBe('Persist')
  })
  test('REQ-PER-03 load failure notifies', async () => {
    vi.spyOn(repository, 'listPamphlets').mockRejectedValueOnce(new Error('x'))
    await useLibraryStore().load()
    expect(useNotificationsStore().items.at(-1)?.key).toBe('notify.loadFailed')
  })
})
