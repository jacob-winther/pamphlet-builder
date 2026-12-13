import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createBlankPamphlet } from '@/domain/factory'
import type { FoldType, PamphletElement } from '@/domain/types'
import * as files from '@/services/files'
import { repository } from '@/services/repository'
import { HISTORY_LIMIT, SAVE_DELAY_MS, useEditorStore } from '@/stores/editor'
import { useLibraryStore } from '@/stores/library'
import { useNotificationsStore } from '@/stores/notifications'
import { autoConfirm, file } from '../helpers'

async function setup(fold: FoldType = 'half', pageCount = 8) {
  const lib = useLibraryStore()
  const p = createBlankPamphlet({ name: 'Doc', paperSize: 'A4', foldType: fold, pageCount })
  await lib.save(p)
  const ed = useEditorStore()
  expect(await ed.open(p.id)).toBe(true)
  return ed
}
const sel = (ed: ReturnType<typeof useEditorStore>) => ed.selected as PamphletElement

afterEach(() => vi.restoreAllMocks())

describe('REQ-EDT-01 open and panels', () => {
  test('open unknown id → false', async () => expect(await useEditorStore().open('nope')).toBe(false))
  test('select panel within range; out of range ignored', async () => {
    const ed = await setup()
    ed.selectPanel(3)
    expect(ed.activePanel).toBe(3)
    ed.selectPanel(4)
    ed.selectPanel(-1)
    expect(ed.activePanel).toBe(3)
  })
  test('labels follow fold type', async () => {
    const ed = await setup('trifold-letter')
    expect(ed.labels.map((l) => l.key)[1]).toBe('panels.insideFlap')
    expect(ed.panelSizes[1].width).toBeCloseTo(97.67, 1)
  })
})

describe('REQ-EDT-04 add elements', () => {
  test.each(['text', 'image', 'rect', 'ellipse', 'line', 'qr', 'table'] as const)('%s is added centred and selected', async (k) => {
    const ed = await setup()
    const id = ed.addElement(k)
    expect(ed.selectedId).toBe(id)
    expect(ed.panel!.elements).toHaveLength(1)
    expect(ed.canUndo).toBe(true)
  })
  test('added to the active panel only', async () => {
    const ed = await setup()
    ed.selectPanel(2)
    ed.addElement('text')
    expect(ed.panels.map((p) => p.elements.length)).toEqual([0, 0, 1, 0])
  })
})

describe('REQ-ELM-02 image upload', () => {
  beforeEach(() => {
    vi.spyOn(files, 'readAsDataUrl').mockResolvedValue('data:image/png;base64,AAAA')
    vi.spyOn(files, 'measureImage').mockResolvedValue({ width: 200, height: 100 })
  })
  test('V png is added with its aspect ratio', async () => {
    const ed = await setup()
    const id = await ed.addImage(file('a.png', 'image/png'))
    const el = ed.findElement(id!)!
    expect(el.type).toBe('image')
    expect(el.width / el.height).toBeCloseTo(2, 1)
    if (el.type === 'image') expect(el.src).toBe('data:image/png;base64,AAAA')
  })
  test.each([
    ['text/plain', 1, 'validation.imageType'],
    ['image/png', 10 * 1024 * 1024 + 1, 'validation.imageSize'],
  ])('I %s (%i bytes) → %s', async (type, size, key) => {
    const ed = await setup()
    const f = file('a', type)
    Object.defineProperty(f, 'size', { value: size })
    expect(await ed.addImage(f)).toBeNull()
    expect(ed.panel!.elements).toHaveLength(0)
    expect(useNotificationsStore().items.at(-1)?.key).toBe(key)
  })
  test('replace image keeps geometry', async () => {
    const ed = await setup()
    const id = ed.addElement('image')!
    vi.mocked(files.readAsDataUrl).mockResolvedValue('data:image/png;base64,BBBB')
    expect(await ed.replaceImage(id, file('b.png', 'image/png'))).toBe(true)
    const el = ed.findElement(id)!
    if (el.type === 'image') expect(el.src).toContain('BBBB')
  })
})

describe('REQ-EDT-13 validated property updates (ECP 2.4/2.5)', () => {
  test.each([
    [{ fontSize: 4 }, true],
    [{ fontSize: 200 }, true],
    [{ fontSize: 3.99 }, false],
    [{ fontSize: 201 }, false],
    [{ fontSize: NaN }, false],
    [{ lineHeight: 0.8 }, true],
    [{ lineHeight: 3.01 }, false],
    [{ color: '#ABCDEF' }, true],
    [{ color: 'red' }, false],
    [{ align: 'justify' }, true],
    [{ align: 'middle' }, false],
    [{ listStyle: 'numbered' }, true],
    [{ fontFamily: 'comic' }, false],
    [{ width: 2 }, true],
    [{ width: 1.99 }, false],
    [{ x: 1000 }, true],
    [{ x: 1000.01 }, false],
    [{ bogus: 1 }, false],
  ])('text %j → %s', async (patch, ok) => {
    const ed = await setup()
    const id = ed.addElement('text')!
    const before = JSON.stringify(ed.findElement(id))
    expect(ed.updateElement(id, patch)).toBe(ok)
    const field = Object.keys(patch)[0]
    if (ok) expect(ed.fieldErrors[field]).toBeUndefined()
    else {
      expect(ed.fieldErrors[field]).toBeDefined()
      expect(JSON.stringify(ed.findElement(id))).toBe(before)
    }
  })
  test('rotation is normalised', async () => {
    const ed = await setup()
    const id = ed.addElement('rect')!
    ed.updateElement(id, { rotation: -90 })
    expect(sel(ed).rotation).toBe(270)
    ed.updateElement(id, { rotation: 725 })
    expect(sel(ed).rotation).toBe(5)
    expect(ed.updateElement(id, { rotation: NaN })).toBe(false)
  })
  test('shape fill accepts null; stroke does not', async () => {
    const ed = await setup()
    const id = ed.addElement('rect')!
    expect(ed.updateElement(id, { fill: null })).toBe(true)
    expect(ed.updateElement(id, { stroke: null })).toBe(false)
    expect(ed.updateElement(id, { strokeWidth: 20 })).toBe(true)
    expect(ed.updateElement(id, { strokeWidth: 20.01 })).toBe(false)
    expect(ed.updateElement(id, { opacity: 0 })).toBe(true)
    expect(ed.updateElement(id, { opacity: 1.01 })).toBe(false)
    expect(ed.updateElement(id, { cornerRadius: 50.01 })).toBe(false)
  })
  test('line height minimum is 1 mm', async () => {
    const ed = await setup()
    const id = ed.addElement('line')!
    expect(ed.updateElement(id, { height: 1 })).toBe(true)
    expect(ed.updateElement(id, { height: 0.99 })).toBe(false)
  })
  test('position is clamped to keep 5 mm visible', async () => {
    const ed = await setup()
    const id = ed.addElement('rect')!
    ed.updateElement(id, { x: -500 })
    expect(sel(ed).x).toBe(5 - sel(ed).width)
  })
  test('REQ-ELM-04 QR: data and error-correction validation; QR stays square', async () => {
    const ed = await setup()
    const id = ed.addElement('qr')!
    expect(ed.updateElement(id, { data: '' })).toBe(false)
    expect(ed.fieldErrors.data.error).toBe('validation.qrEmpty')
    expect(ed.updateElement(id, { data: 'a'.repeat(1300) })).toBe(true) // fits at M
    expect(ed.updateElement(id, { errorCorrection: 'H' })).toBe(false) // too long at H
    expect(sel(ed)).toMatchObject({ errorCorrection: 'M' })
    expect(ed.updateElement(id, { width: 40 })).toBe(true)
    expect(sel(ed)).toMatchObject({ width: 40, height: 40 })
  })
  test('errors are cleared when the field becomes valid', async () => {
    const ed = await setup()
    const id = ed.addElement('text')!
    ed.updateElement(id, { fontSize: 1 })
    expect(ed.fieldErrors.fontSize).toBeDefined()
    ed.updateElement(id, { fontSize: 12 })
    expect(ed.fieldErrors.fontSize).toBeUndefined()
  })
})

describe('REQ-EDT-11 locked elements', () => {
  test('locked: property edits, drag, nudge and delete refused; unlock allowed; duplicate unlocked', async () => {
    const ed = await setup()
    const id = ed.addElement('rect')!
    ed.updateElement(id, { locked: true })
    const { x } = sel(ed)
    expect(ed.updateElement(id, { x: 10 })).toBe(false)
    expect(ed.fieldErrors.x.error).toBe('validation.locked')
    expect(ed.beginGesture(id)).toBe(false)
    ed.nudge(5, 0)
    expect(sel(ed).x).toBe(x)
    expect(ed.deleteSelected()).toBe(false)
    const dup = ed.duplicateSelected()!
    expect(ed.findElement(dup)!.locked).toBe(false)
    ed.select(id)
    expect(ed.updateElement(id, { locked: false })).toBe(true)
    expect(ed.deleteSelected()).toBe(true)
  })
})

describe('REQ-EDT-12 undo/redo (ECP 2.11)', () => {
  test('change → undo → redo', async () => {
    const ed = await setup()
    ed.addElement('text')
    expect(ed.panel!.elements).toHaveLength(1)
    ed.undo()
    expect(ed.panel!.elements).toHaveLength(0)
    expect(ed.canRedo).toBe(true)
    ed.redo()
    expect(ed.panel!.elements).toHaveLength(1)
  })
  test('new change after undo clears redo', async () => {
    const ed = await setup()
    ed.addElement('text')
    ed.undo()
    ed.addElement('rect')
    expect(ed.canRedo).toBe(false)
  })
  test(`only the last ${HISTORY_LIMIT} steps are undoable`, async () => {
    const ed = await setup()
    for (let i = 0; i < HISTORY_LIMIT + 1; i++) ed.addElement('rect')
    let n = 0
    while (ed.canUndo) {
      ed.undo()
      n++
    }
    expect(n).toBe(HISTORY_LIMIT)
    expect(ed.panel!.elements).toHaveLength(1)
  })
  test('a drag gesture is one step; a gesture without movement is none', async () => {
    const ed = await setup()
    const id = ed.addElement('rect')!
    const steps = ed.past.length
    ed.beginGesture(id)
    ed.endGesture()
    expect(ed.past.length).toBe(steps)
    ed.beginGesture(id)
    ed.dragTo(id, 10, 10)
    ed.dragTo(id, 20, 15)
    ed.dragTo(id, 30, 20)
    ed.endGesture()
    expect(ed.past.length).toBe(steps + 1)
    const moved = { ...sel(ed) }
    ed.undo()
    expect(sel(ed).x).not.toBe(moved.x)
  })
  test('undo with empty history does nothing', async () => {
    const ed = await setup()
    ed.undo()
    ed.redo()
    expect(ed.panels).toHaveLength(4)
  })
})

describe('REQ-EDT-06/07/08 gestures', () => {
  test('drag uses cumulative delta from the gesture origin and snaps to guides', async () => {
    const ed = await setup()
    const id = ed.addElement('rect')!
    ed.updateElement(id, { x: 30, y: 30 })
    ed.beginGesture(id)
    ed.dragTo(id, -24.5, 10.3) // x → 5.5, within 2 mm of the safe margin at 5
    expect(sel(ed)).toMatchObject({ x: 5, y: 40.3 })
    ed.dragTo(id, -28, 0) // x → 2 → snaps to 0 (2 mm) beats 5 (3 mm)
    expect(sel(ed).x).toBe(0)
    ed.endGesture()
  })
  test('snap to grid rounds free positions to 5 mm', async () => {
    const ed = await setup()
    const id = ed.addElement('rect')!
    ed.updateElement(id, { x: 30, y: 30 })
    ed.toggle('snapToGrid')
    ed.beginGesture(id)
    ed.dragTo(id, 1.4, 2.7)
    expect(sel(ed)).toMatchObject({ x: 30, y: 35 })
  })
  test('resize from se keeps top-left; QR stays square', async () => {
    const ed = await setup()
    const id = ed.addElement('rect')!
    ed.updateElement(id, { x: 10, y: 10, width: 20, height: 10 })
    ed.beginGesture(id)
    ed.resizeTo(id, 'se', 5, 5, false)
    expect(sel(ed)).toMatchObject({ x: 10, y: 10, width: 25, height: 15 })
    ed.endGesture()
    const q = ed.addElement('qr')!
    ed.beginGesture(q)
    ed.resizeTo(q, 'e', 10, 0, false)
    expect(sel(ed).width).toBe(sel(ed).height)
  })
  test('rotate gesture snaps with shift', async () => {
    const ed = await setup()
    const id = ed.addElement('rect')!
    ed.beginGesture(id)
    ed.rotateTo(id, 52, true)
    expect(sel(ed).rotation).toBe(45)
    ed.rotateTo(id, -30, false)
    expect(sel(ed).rotation).toBe(330)
  })
  test('nudge by 1 mm / 10 mm via shortcuts', async () => {
    const ed = await setup()
    const id = ed.addElement('rect')!
    ed.updateElement(id, { x: 20, y: 20 })
    const k = (key: string, shift = false) => ed.handleShortcut({ key, ctrl: false, shift, inInput: false })
    k('ArrowRight')
    k('ArrowDown', true)
    k('ArrowLeft', true)
    k('ArrowUp')
    expect(sel(ed)).toMatchObject({ x: 11, y: 29 })
  })
})

describe('REQ-EDT-05/09/10 commands', () => {
  test('layer order', async () => {
    const ed = await setup()
    const a = ed.addElement('rect')!
    const b = ed.addElement('ellipse')!
    const c = ed.addElement('text')!
    const ids = () => ed.panel!.elements.map((e) => e.id)
    ed.select(a)
    ed.layer('front')
    expect(ids()).toEqual([b, c, a])
    ed.layer('backward')
    expect(ids()).toEqual([b, a, c])
    ed.layer('back')
    expect(ids()).toEqual([a, b, c])
    ed.layer('backward') // already at back: no-op, no history
    const steps = ed.past.length
    ed.layer('back')
    expect(ed.past.length).toBe(steps)
    ed.layer('forward')
    expect(ids()).toEqual([b, a, c])
  })
  test('duplicate offsets by 5 mm', async () => {
    const ed = await setup()
    const id = ed.addElement('rect')!
    const orig = { ...ed.findElement(id)! }
    const dup = ed.duplicateSelected()!
    expect(ed.findElement(dup)).toMatchObject({ x: orig.x + 5, y: orig.y + 5 })
  })
  test('copy/paste: same panel offsets, other panel keeps position', async () => {
    const ed = await setup()
    const id = ed.addElement('text')!
    const orig = { ...ed.findElement(id)! }
    expect(ed.copySelected()).toBe(true)
    expect(await ed.pasteFromClipboard([])).toBe(true)
    expect(sel(ed)).toMatchObject({ x: orig.x + 5, y: orig.y + 5 })
    ed.selectPanel(3)
    ed.paste()
    expect(ed.panel!.elements).toHaveLength(1)
    expect(sel(ed)).toMatchObject({ x: orig.x, y: orig.y })
  })
  test('Escape clears selection, Delete removes, nothing selected → not handled', async () => {
    const ed = await setup()
    ed.addElement('rect')
    const k = (key: string) => ed.handleShortcut({ key, ctrl: false, shift: false, inInput: false })
    expect(k('Delete')).toBe(true)
    expect(ed.panel!.elements).toHaveLength(0)
    expect(k('Delete')).toBe(false)
    expect(k('ArrowLeft')).toBe(false)
    ed.addElement('rect')
    k('Escape')
    expect(ed.selectedId).toBeNull()
  })
  test('REQ-EDT-16 shortcuts ignored while typing in an input', async () => {
    const ed = await setup()
    ed.addElement('rect')
    expect(ed.handleShortcut({ key: 'Delete', ctrl: false, shift: false, inInput: true })).toBe(false)
    expect(ed.handleShortcut({ key: 'z', ctrl: true, shift: false, inInput: true })).toBe(false)
    expect(ed.panel!.elements).toHaveLength(1)
  })
  test('Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y', async () => {
    const ed = await setup()
    ed.addElement('rect')
    ed.handleShortcut({ key: 'z', ctrl: true, shift: false, inInput: false })
    expect(ed.panel!.elements).toHaveLength(0)
    ed.handleShortcut({ key: 'Z', ctrl: true, shift: true, inInput: false })
    expect(ed.panel!.elements).toHaveLength(1)
    ed.undo()
    ed.handleShortcut({ key: 'y', ctrl: true, shift: false, inInput: false })
    expect(ed.panel!.elements).toHaveLength(1)
  })
  test('REQ-EDT-15 panel background validated', async () => {
    const ed = await setup()
    expect(ed.setPanelBackground('#ff0000')).toBe(true)
    expect(ed.panel!.background).toBe('#ff0000')
    expect(ed.setPanelBackground('blue')).toBe(false)
    expect(ed.fieldErrors.panelBackground).toBeDefined()
  })
})

describe('REQ-ELM-05 table operations (ECP 2.8)', () => {
  test('bounds 1..30 rows, 1..10 cols', async () => {
    const ed = await setup()
    const id = ed.addElement('table')!
    const t = () => ed.findElement(id) as Extract<PamphletElement, { type: 'table' }>
    expect(t().rows).toHaveLength(3)
    while (ed.tableEdit(id, 'removeRow'));
    expect(t().rows).toHaveLength(1)
    while (ed.tableEdit(id, 'addRow'));
    expect(t().rows).toHaveLength(30)
    while (ed.tableEdit(id, 'removeCol'));
    expect(t().rows[0]).toHaveLength(1)
    while (ed.tableEdit(id, 'addCol'));
    expect(t().rows[0]).toHaveLength(10)
    ed.setCell(id, 0, 0, 'Hello')
    expect(t().rows[0][0]).toBe('Hello')
    ed.setCell(id, 99, 0, 'x') // out of range ignored
  })
})

describe('REQ-FMT-04/05 document-level changes', () => {
  test('paper size change scales and is undoable', async () => {
    const ed = await setup()
    const id = ed.addElement('rect')!
    ed.updateElement(id, { x: 10 })
    ed.changePaperSize('A3')
    expect(ed.pamphlet!.paperSize).toBe('A3')
    expect(ed.findElement(id)!.x).toBeCloseTo(14.14, 1)
    ed.undo()
    expect(ed.pamphlet!.paperSize).toBe('A4')
  })
  test('booklet page count: increase, invalid, decrease with content asks', async () => {
    const ed = await setup('booklet', 8)
    expect(await ed.setPageCount(12)).toBe(true)
    expect(ed.panels).toHaveLength(12)
    expect(await ed.setPageCount(10)).toBe(false)
    expect(ed.fieldErrors.pageCount.error).toBe('validation.pageCountMultiple')
    expect(await ed.setPageCount(68)).toBe(false)
    ed.selectPanel(9)
    ed.addElement('text')
    const spy = autoConfirm(false)
    expect(await ed.setPageCount(8)).toBe(false)
    expect(ed.panels).toHaveLength(12)
    spy.mockResolvedValue(true)
    expect(await ed.setPageCount(8)).toBe(true)
    expect(ed.panels).toHaveLength(8)
    expect(ed.activePanel).toBeLessThan(8)
  })
  test('page count on non-booklet is refused', async () => {
    const ed = await setup('half')
    expect(await ed.setPageCount(8)).toBe(false)
  })
  test('rename validated', async () => {
    const ed = await setup()
    expect(ed.rename('')).toBe(false)
    expect(ed.rename(' New ')).toBe(true)
    expect(ed.pamphlet!.name).toBe('New')
  })
})

describe('REQ-PER-01/02/03 auto-save', () => {
  test('changes are saved after the debounce delay', async () => {
    const ed = await setup()
    ed.addElement('text')
    expect(ed.saveState).toBe('saving')
    // Real timers: fake timers would also freeze fake-indexeddb.
    await vi.waitFor(() => expect(ed.saveState).toBe('saved'), { timeout: SAVE_DELAY_MS + 1000 })
    const stored = await repository.listPamphlets()
    expect(stored[0].panels[0].elements).toHaveLength(1)
  })
  test('storage failure → error state and notification; document kept', async () => {
    const ed = await setup()
    vi.spyOn(repository, 'savePamphlet').mockRejectedValue(new Error('QuotaExceededError'))
    ed.addElement('text')
    await ed.flushSave()
    expect(ed.saveState).toBe('error')
    expect(useNotificationsStore().items.at(-1)).toMatchObject({ kind: 'error', key: 'notify.saveFailed' })
    expect(ed.panel!.elements).toHaveLength(1)
  })
})

describe('REQ-MCP-05 transaction', () => {
  test('several changes → one undo step', async () => {
    const ed = await setup()
    ed.transaction(() => {
      ed.addElement('text')
      ed.addElement('rect')
      return true
    })
    expect(ed.past).toHaveLength(1)
    ed.undo()
    expect(ed.panel!.elements).toHaveLength(0)
  })
  test('failed result → rolled back, no step', async () => {
    const ed = await setup()
    ed.transaction(() => (ed.addElement('text'), false))
    expect(ed.panel!.elements).toHaveLength(0)
    expect(ed.past).toHaveLength(0)
  })
  test('throw → rolled back and rethrown', async () => {
    const ed = await setup()
    expect(() =>
      ed.transaction(() => {
        ed.addElement('text')
        throw new Error('x')
      }),
    ).toThrow('x')
    expect(ed.panel!.elements).toHaveLength(0)
    expect(ed.batch).toBeNull()
  })
  test('no change → no step', async () => {
    const ed = await setup()
    ed.transaction(() => true)
    expect(ed.past).toHaveLength(0)
  })
  test('a new step clears redo', async () => {
    const ed = await setup()
    ed.addElement('text')
    ed.undo()
    ed.transaction(() => Boolean(ed.addElement('rect')))
    expect(ed.canRedo).toBe(false)
  })
})

describe('REQ-ELM-05 table rows property', () => {
  test('V rows replace the table body; I ragged rejected', async () => {
    const ed = await setup()
    const id = ed.addElement('table')!
    expect(ed.updateElement(id, { rows: [['a', 'b']] })).toBe(true)
    expect(sel(ed)).toMatchObject({ rows: [['a', 'b']] })
    expect(ed.updateElement(id, { rows: [['a'], ['b', 'c']] })).toBe(false)
    expect(ed.fieldErrors.rows?.error).toBe('validation.tableRagged')
  })
})

describe('REQ-ELM-07 paste image from the clipboard (ECP 2.14)', () => {
  beforeEach(() => {
    vi.spyOn(files, 'readAsDataUrl').mockResolvedValue('data:image/png;base64,AAAA')
    vi.spyOn(files, 'measureImage').mockResolvedValue({ width: 200, height: 100 })
  })
  test.each([
    ['PNG', 'image/png'],
    ['JPEG', 'image/jpeg'],
    ['WebP', 'image/webp'],
    ['GIF', 'image/gif'],
  ])('V %s → image added to the active panel, selected, one undo step', async (_, type) => {
    const ed = await setup()
    ed.selectPanel(2)
    expect(await ed.pasteFromClipboard([file('image', type)])).toBe(true)
    expect(ed.panels[2].elements).toHaveLength(1)
    expect(sel(ed)).toMatchObject({ type: 'image', src: 'data:image/png;base64,AAAA' })
    expect(sel(ed).width / sel(ed).height).toBeCloseTo(2, 1)
    expect(ed.past).toHaveLength(1)
  })
  test('V exactly 10 MiB (max) accepted', async () => {
    const ed = await setup()
    const big = new File([new Uint8Array(10 * 1024 * 1024)], 'big.png', { type: 'image/png' })
    expect(await ed.pasteFromClipboard([big])).toBe(true)
  })
  test('V several files: the image is used', async () => {
    const ed = await setup()
    expect(await ed.pasteFromClipboard([file('a.txt', 'text/plain'), file('b.png', 'image/png')])).toBe(true)
    expect(sel(ed).type).toBe('image')
  })
  test('image wins over the editor clipboard', async () => {
    const ed = await setup()
    ed.addElement('rect')
    ed.copySelected()
    await ed.pasteFromClipboard([file('b.png', 'image/png')])
    expect(sel(ed).type).toBe('image')
  })
  test.each([
    ['SVG', file('a.svg', 'image/svg+xml'), 'validation.imageType'],
    ['BMP', file('a.bmp', 'image/bmp'), 'validation.imageType'],
    ['10 MiB + 1 B', new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' }), 'validation.imageSize'],
    ['empty', file('e.png', 'image/png', new Uint8Array(0)), 'validation.imageEmpty'],
  ])('I %s → rejected with a message, nothing added', async (_, f, key) => {
    const ed = await setup()
    expect(await ed.pasteFromClipboard([f])).toBe(false)
    expect(ed.panel!.elements).toHaveLength(0)
    expect(useNotificationsStore().items.at(-1)?.key).toBe(key)
  })
  test('no image, element copied → element pasted', async () => {
    const ed = await setup()
    ed.addElement('ellipse')
    ed.copySelected()
    expect(await ed.pasteFromClipboard([file('a.txt', 'text/plain')])).toBe(true)
    expect(ed.panel!.elements).toHaveLength(2)
  })
  test('no image, nothing copied → nothing happens', async () => {
    const ed = await setup()
    expect(await ed.pasteFromClipboard([])).toBe(false)
    expect(ed.past).toHaveLength(0)
  })
  test('copy with nothing selected → false', async () => {
    const ed = await setup()
    expect(ed.copySelected()).toBe(false)
  })
  test('Ctrl/Cmd + C and V are left to the clipboard events', async () => {
    const ed = await setup()
    ed.addElement('text')
    expect(ed.handleShortcut({ key: 'c', ctrl: true, shift: false, inInput: false })).toBe(false)
    expect(ed.handleShortcut({ key: 'v', ctrl: true, shift: false, inInput: false })).toBe(false)
  })
})
