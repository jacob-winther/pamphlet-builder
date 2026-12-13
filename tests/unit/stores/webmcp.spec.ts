import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { PDFDocument } from 'pdf-lib'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createBlankPamphlet } from '@/domain/factory'
import type { FoldType, Pamphlet } from '@/domain/types'
import * as files from '@/services/files'
import type { ModelContextTool } from '@/services/modelContext'
import { useEditorStore } from '@/stores/editor'
import { setRasterizer, useExporterStore } from '@/stores/exporter'
import { useLibraryStore } from '@/stores/library'
import { useSettingsStore } from '@/stores/settings'
import { useTemplatesStore } from '@/stores/templates'
import { useWebMcpStore } from '@/stores/webmcp'
import { READ_ONLY_TOOLS, TOOL_SPECS } from '@/stores/webmcpTools'
import { autoConfirm, PNG_1PX } from '../helpers'

type R = Record<string, any>
const ALL_TOOLS = [
  'list_pamphlets',
  'list_templates',
  'create_pamphlet',
  'open_pamphlet',
  'get_pamphlet',
  'add_element',
  'update_element',
  'delete_element',
  'set_panel_background',
  'update_pamphlet',
  'undo',
  'redo',
  'export_pdf',
]

let mcp: ReturnType<typeof useWebMcpStore>
const call = (name: string, args: unknown = {}) => mcp.call(name, args) as Promise<R>

async function openDoc(fold: FoldType = 'half', pageCount = 8): Promise<Pamphlet> {
  const p = createBlankPamphlet({ name: 'Doc', paperSize: 'A4', foldType: fold, pageCount })
  await useLibraryStore().save(p)
  expect((await call('open_pamphlet', { id: p.id })).ok).toBe(true)
  return p
}

beforeEach(() => {
  mcp = useWebMcpStore()
})
afterEach(() => {
  mcp.stop()
  delete (document as unknown as Record<string, unknown>).modelContext
  vi.restoreAllMocks()
})

/* ------------------------------------------------------------------ */

describe('REQ-MCP-01 registration', () => {
  test('V document.modelContext → every tool in table 4.9.1 registered', async () => {
    const tools: ModelContextTool[] = []
    ;(document as unknown as Record<string, unknown>).modelContext = { registerTool: (t: ModelContextTool) => void tools.push(t) }
    await mcp.start()
    expect(mcp.available).toBe(true)
    expect(tools.map((t) => t.name)).toEqual(ALL_TOOLS)
    expect(mcp.registered).toEqual(ALL_TOOLS)
    expect(mcp.active).toBe(true)
  })
  test('tool names in the requirements table match the implementation', () => {
    const spec = readFileSync(join(__dirname, '../../../docs/REQUIREMENTS.md'), 'utf8')
    const table = spec.slice(spec.indexOf('Table 4.9.1'))
    const names = [...table.matchAll(/^\| `([a-z_]+)`(?: \/ `([a-z_]+)`)? \|/gm)].flatMap((m) => [m[1], m[2]].filter(Boolean))
    expect(names.sort()).toEqual([...ALL_TOOLS].sort())
  })
  test('I API missing → nothing registered, no error', async () => {
    await mcp.start()
    expect(mcp.available).toBe(false)
    expect(mcp.registered).toEqual([])
    expect(mcp.active).toBe(false)
  })
  test('start twice → registered once', async () => {
    const reg = vi.fn()
    ;(document as unknown as Record<string, unknown>).modelContext = { registerTool: reg }
    await Promise.all([mcp.start(), mcp.start()])
    await mcp.start()
    expect(reg).toHaveBeenCalledTimes(ALL_TOOLS.length)
  })
  test('I one tool refused → left out of the count', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    ;(document as unknown as Record<string, unknown>).modelContext = {
      registerTool: (t: ModelContextTool) => {
        if (t.name === 'undo') throw new Error('refused')
      },
    }
    await mcp.start()
    expect(mcp.registered).toHaveLength(ALL_TOOLS.length - 1)
    expect(mcp.registered).not.toContain('undo')
  })
  test('stop aborts the registration signal', async () => {
    let signal: AbortSignal | undefined
    ;(document as unknown as Record<string, unknown>).modelContext = {
      registerTool: (_t: ModelContextTool, o: { signal: AbortSignal }) => void (signal = o.signal),
    }
    await mcp.start()
    mcp.stop()
    expect(signal!.aborted).toBe(true)
    expect(mcp.registered).toEqual([])
  })
  test('execute returns a plain JSON object; JSON-string input (older preview) is accepted', async () => {
    const tools: ModelContextTool[] = []
    ;(document as unknown as Record<string, unknown>).modelContext = { registerTool: (t: ModelContextTool) => void tools.push(t) }
    await mcp.start()
    const list = tools.find((t) => t.name === 'list_templates')!
    const r = (await list.execute(JSON.stringify({ category: 'church' }) as never)) as R
    expect(r.ok).toBe(true)
    expect(JSON.parse(JSON.stringify(r))).toEqual(r)
    expect(r.templates.every((t: R) => t.category === 'church')).toBe(true)
  })
  test('unknown tool name → error', async () => expect((await call('fly')).ok).toBe(false))
})

describe('REQ-MCP-07 read-only annotations', () => {
  test('exactly the reading tools are read-only', () => {
    expect(READ_ONLY_TOOLS.sort()).toEqual(['get_pamphlet', 'list_pamphlets', 'list_templates'])
  })
  test('no tool deletes pamphlets or templates', () => {
    expect(TOOL_SPECS.map((t) => t.name).filter((n) => /pamphlet|template/.test(n) && /delete|remove/.test(n))).toEqual([])
  })
  test('every tool has an object input schema and a description', () => {
    for (const t of TOOL_SPECS) {
      expect(t.inputSchema.type).toBe('object')
      expect(t.description.length).toBeGreaterThan(10)
    }
  })
})

/* ------------------------------------------------------------------ */

describe('REQ-MCP-06 open pamphlet required', () => {
  test.each([
    ['get_pamphlet', {}],
    ['add_element', { panel: 1, type: 'text' }],
    ['update_element', { id: 'x', properties: { x: 1 } }],
    ['delete_element', { id: 'x' }],
    ['set_panel_background', { panel: 1, color: '#000000' }],
    ['update_pamphlet', { name: 'X' }],
    ['undo', {}],
    ['redo', {}],
    ['export_pdf', {}],
  ])('I %s without an open pamphlet → error naming open_pamphlet', async (name, args) => {
    const r = await call(name, args)
    expect(r.ok).toBe(false)
    expect(r.error).toMatch(/open_pamphlet/)
  })
  test('I open_pamphlet unknown id → error', async () => {
    const r = await call('open_pamphlet', { id: 'nope' })
    expect(r).toMatchObject({ ok: false, fields: { id: expect.any(String) } })
  })
  test('I open_pamphlet missing id → error', async () => expect((await call('open_pamphlet', {})).fields.id).toBeDefined())
  test('V open_pamphlet opens it in the editor', async () => {
    const p = await openDoc()
    expect(useEditorStore().pamphlet?.id).toBe(p.id)
  })
  test('open_pamphlet uses router navigation when started with a navigate function', async () => {
    const p = createBlankPamphlet({ name: 'Nav', paperSize: 'A4', foldType: 'flat' })
    await useLibraryStore().save(p)
    const navigate = vi.fn(async (path: string) => {
      await useEditorStore().open(path.replace('/edit/', ''))
    })
    await mcp.start({ navigate })
    expect((await call('open_pamphlet', { id: p.id })).ok).toBe(true)
    expect(navigate).toHaveBeenCalledWith(`/edit/${p.id}`)
  })
})

/* ------------------------------------------------------------------ */

describe('REQ-MCP-04 list tools', () => {
  test('list_pamphlets: newest first, summary fields, ISO dates', async () => {
    const lib = useLibraryStore()
    await lib.save({ ...createBlankPamphlet({ name: 'Old', paperSize: 'A4', foldType: 'flat' }), updatedAt: 1000 })
    await lib.save({ ...createBlankPamphlet({ name: 'New', paperSize: 'A3', foldType: 'booklet', pageCount: 12 }), updatedAt: 2000 })
    const r = await call('list_pamphlets')
    expect(r.pamphlets.map((p: R) => p.name)).toEqual(['New', 'Old'])
    expect(r.pamphlets[0]).toMatchObject({ paperSize: 'A3', foldType: 'booklet', pageCount: 12, updatedAt: new Date(2000).toISOString() })
  })
  test('list_pamphlets: empty library → []', async () => expect((await call('list_pamphlets')).pamphlets).toEqual([]))
  test('list_templates: all built-ins without filter', async () => {
    const r = await call('list_templates')
    expect(r.templates.length).toBeGreaterThanOrEqual(15)
    expect(r.templates[0]).toMatchObject({ id: expect.any(String), category: expect.any(String), builtIn: true })
  })
  test.each([
    ['category', 'church'],
    ['foldType', 'booklet'],
  ])('V filter by %s', async (k, v) => {
    const r = await call('list_templates', { [k]: v })
    expect(r.templates.length).toBeGreaterThan(0)
    expect(r.templates.every((t: R) => t[k] === v)).toBe(true)
  })
  test.each([
    ['category', 'sports'],
    ['foldType', 'gatefold'],
  ])('I filter %s=%s → error', async (k, v) => expect((await call('list_templates', { [k]: v })).fields[k]).toBeDefined())
  test('templates follow the UI language (REQ-I18N-04)', async () => {
    const en = (await call('list_templates')).templates[0].name
    useSettingsStore().setLocale('da')
    expect((await call('list_templates')).templates[0].name).not.toBe(en)
  })
})

/* ------------------------------------------------------------------ */

describe('REQ-MCP-03 create_pamphlet inputs (ECP 2.13)', () => {
  test('V name only → A4 half-fold, opened', async () => {
    const r = await call('create_pamphlet', { name: '  Summer  ' })
    expect(r.ok).toBe(true)
    expect(r.pamphlet).toMatchObject({ name: 'Summer', paperSize: 'A4', foldType: 'half', orientation: 'portrait', pageCount: 4 })
    expect(useEditorStore().pamphlet?.id).toBe(r.pamphlet.id)
    expect(useLibraryStore().byId(r.pamphlet.id)).toBeDefined()
  })
  test.each([
    ['flat landscape A3', { foldType: 'flat', orientation: 'landscape', paperSize: 'A3' }, { pageCount: 2, orientation: 'landscape', paperSize: 'A3' }],
    ['trifold-letter', { foldType: 'trifold-letter' }, { pageCount: 6 }],
    ['trifold-z', { foldType: 'trifold-z' }, { pageCount: 6 }],
    ['booklet 8 (min)', { foldType: 'booklet', pageCount: 8 }, { pageCount: 8 }],
    ['booklet 64 (max)', { foldType: 'booklet', pageCount: 64 }, { pageCount: 64 }],
    ['booklet default pages', { foldType: 'booklet' }, { pageCount: 8 }],
    ['folded type forces portrait', { foldType: 'half', orientation: 'landscape' }, { orientation: 'portrait' }],
  ])('V %s', async (_, args, expected) => {
    const r = await call('create_pamphlet', { name: 'X', ...args })
    expect(r.ok).toBe(true)
    expect(r.pamphlet).toMatchObject(expected)
  })
  test.each([
    ['name missing', {}, 'name'],
    ['name empty', { name: '' }, 'name'],
    ['name whitespace', { name: '   ' }, 'name'],
    ['name 101 chars', { name: 'x'.repeat(101) }, 'name'],
    ['name not a string', { name: 42 }, 'name'],
    ['paperSize A5', { name: 'X', paperSize: 'A5' }, 'paperSize'],
    ['paperSize number', { name: 'X', paperSize: 7 }, 'paperSize'],
    ['foldType gatefold', { name: 'X', foldType: 'gatefold' }, 'foldType'],
    ['orientation diagonal', { name: 'X', foldType: 'flat', orientation: 'diagonal' }, 'orientation'],
    ['pageCount 4', { name: 'X', foldType: 'booklet', pageCount: 4 }, 'pageCount'],
    ['pageCount 68', { name: 'X', foldType: 'booklet', pageCount: 68 }, 'pageCount'],
    ['pageCount 10', { name: 'X', foldType: 'booklet', pageCount: 10 }, 'pageCount'],
    ['pageCount 8.5', { name: 'X', foldType: 'booklet', pageCount: 8.5 }, 'pageCount'],
    ['templateId unknown', { name: 'X', templateId: 'nope' }, 'templateId'],
    ['templateId not a string', { name: 'X', templateId: 5 }, 'templateId'],
  ])('I %s → error on %s, nothing created', async (_, args, field) => {
    const r = await call('create_pamphlet', args)
    expect(r.ok).toBe(false)
    expect(r.fields[field]).toEqual(expect.any(String))
    expect(useLibraryStore().pamphlets).toHaveLength(0)
  })
  test('error messages are English in a Danish UI (A8)', async () => {
    useSettingsStore().setLocale('da')
    const r = await call('create_pamphlet', { name: '' })
    expect(r.fields.name).toBe('Please enter a name.')
  })
  test('V built-in template fixes fold type and page count (REQ-TPL-04)', async () => {
    const tpl = (await call('list_templates', { foldType: 'booklet' })).templates[0]
    const r = await call('create_pamphlet', { name: 'From tpl', templateId: tpl.id, foldType: 'flat', paperSize: 'A3' })
    expect(r.pamphlet).toMatchObject({ foldType: 'booklet', pageCount: tpl.pageCount, paperSize: 'A3', name: 'From tpl' })
    expect(useEditorStore().panels.some((p) => p.elements.length > 0)).toBe(true)
  })
  test('V custom template id', async () => {
    const p = createBlankPamphlet({ name: 'Base', paperSize: 'A4', foldType: 'trifold-z' })
    await useTemplatesStore().saveFromPamphlet(p, 'Mine')
    const id = useTemplatesStore().custom[0].id
    const r = await call('create_pamphlet', { name: 'X', templateId: id })
    expect(r.pamphlet.foldType).toBe('trifold-z')
  })
})

/* ------------------------------------------------------------------ */

describe('REQ-MCP-04 get_pamphlet', () => {
  test('panels are 1-based with English labels, sizes in mm and elements', async () => {
    useSettingsStore().setLocale('da')
    await openDoc('trifold-letter')
    await call('add_element', { panel: 2, type: 'text', properties: { text: 'Hej' } })
    const r = await call('get_pamphlet')
    expect(r.panels).toHaveLength(6)
    expect(r.panels[0]).toMatchObject({ panel: 1, label: 'Cover' })
    expect(r.panels[1]).toMatchObject({ panel: 2, label: 'Inside flap' })
    expect(r.panels[1].width).toBeCloseTo(97.67, 1)
    expect(r.panels[1].elements[0]).toMatchObject({ type: 'text', text: 'Hej' })
    expect(r).toMatchObject({ units: { length: 'mm', fontSize: 'pt' }, safeMarginMm: 5, activePanel: 2 })
  })
  test('image data is never returned', async () => {
    await openDoc()
    vi.spyOn(files, 'readAsDataUrl').mockResolvedValue('data:image/png;base64,AAAA')
    vi.spyOn(files, 'measureImage').mockResolvedValue({ width: 10, height: 10 })
    await useEditorStore().addImage(new File([PNG_1PX as BlobPart], 'a.png', { type: 'image/png' }))
    const r = await call('get_pamphlet')
    expect(r.panels[0].elements[0]).toMatchObject({ type: 'image', src: '[image]' })
    expect(JSON.stringify(r)).not.toContain('base64')
  })
})

/* ------------------------------------------------------------------ */

describe('REQ-MCP-03/05 add_element (ECP 2.13)', () => {
  beforeEach(async () => {
    await openDoc()
  })
  test.each(['text', 'rect', 'ellipse', 'line', 'qr', 'table'])('V type %s → added, selected, one undo step', async (type) => {
    const ed = useEditorStore()
    const r = await call('add_element', { panel: 3, type })
    expect(r.ok).toBe(true)
    expect(ed.activePanel).toBe(2)
    expect(ed.selectedId).toBe(r.element.id)
    expect(ed.past).toHaveLength(1)
  })
  test.each([
    ['panel 1 (min)', 1],
    ['panel n (max)', 4],
  ])('V %s', async (_, panel) => expect((await call('add_element', { panel, type: 'text' })).panel).toBe(panel))
  test.each([
    ['panel 0', 0],
    ['panel n+1', 5],
    ['panel 1.5', 1.5],
    ['panel "1"', '1'],
    ['panel missing', undefined],
  ])('I %s → error', async (_, panel) => {
    const r = await call('add_element', { panel, type: 'text' })
    expect(r.fields.panel).toMatch(/1 to 4/)
  })
  test.each(['image', 'circle', undefined])('I type %s → error', async (type) => {
    const r = await call('add_element', { panel: 1, type })
    expect(r.fields.type).toBeDefined()
    expect(useEditorStore().panels[0].elements).toHaveLength(0)
  })
  test('V properties applied in the same undo step', async () => {
    const ed = useEditorStore()
    const r = await call('add_element', {
      panel: 1,
      type: 'text',
      properties: { text: 'Hello', fontSize: 4, x: 10, y: 20, color: '#ABCDEF', bold: true, align: 'center' },
    })
    expect(r.element).toMatchObject({ text: 'Hello', fontSize: 4, x: 10, y: 20, color: '#ABCDEF', bold: true, align: 'center' })
    expect(ed.past).toHaveLength(1)
    ed.undo()
    expect(ed.panels[0].elements).toHaveLength(0)
  })
  test('V table with rows', async () => {
    const rows = [['Day', 'Time'], ['Sun', '10:00'], ['Wed', '19:00']]
    const r = await call('add_element', { panel: 1, type: 'table', properties: { rows, headerRow: true } })
    expect(r.element.rows).toEqual(rows)
  })
  test('V qr with data', async () => {
    const r = await call('add_element', { panel: 1, type: 'qr', properties: { data: 'https://example.com', errorCorrection: 'H' } })
    expect(r.element).toMatchObject({ data: 'https://example.com', errorCorrection: 'H' })
  })
  test.each([
    ['fontSize 3.99', 'text', { fontSize: 3.99 }, 'fontSize'],
    ['fontSize 200.01', 'text', { fontSize: 200.01 }, 'fontSize'],
    ['colour red', 'text', { color: 'red' }, 'color'],
    ['unknown field', 'text', { glow: true }, 'glow'],
    ['lineHeight 3.01', 'text', { lineHeight: 3.01 }, 'lineHeight'],
    ['strokeWidth -0.01', 'rect', { strokeWidth: -0.01 }, 'strokeWidth'],
    ['opacity 1.01', 'ellipse', { opacity: 1.01 }, 'opacity'],
    ['width 1.99', 'rect', { width: 1.99 }, 'width'],
    ['qr empty data', 'qr', { data: '' }, 'data'],
    ['table 31 rows', 'table', { rows: Array.from({ length: 31 }, () => ['a']) }, 'rows'],
    ['table 11 columns', 'table', { rows: [Array.from({ length: 11 }, () => 'a')] }, 'rows'],
    ['table ragged', 'table', { rows: [['a', 'b'], ['c']] }, 'rows'],
    ['rows on a text box', 'text', { rows: [['a']] }, 'rows'],
  ])('I %s → error, nothing added, no undo step', async (_, type, properties, field) => {
    const ed = useEditorStore()
    const r = await call('add_element', { panel: 1, type, properties })
    expect(r.ok).toBe(false)
    expect(r.fields[field]).toEqual(expect.any(String))
    expect(ed.panels.flatMap((p) => p.elements)).toHaveLength(0)
    expect(ed.past).toHaveLength(0)
    expect(ed.fieldErrors).toEqual({})
  })
  test('I properties not an object → error', async () => {
    expect((await call('add_element', { panel: 1, type: 'text', properties: [1] })).fields.properties).toBeDefined()
  })
})

describe('REQ-MCP-03/05 update_element and delete_element', () => {
  let id: string
  beforeEach(async () => {
    await openDoc()
    id = (await call('add_element', { panel: 2, type: 'rect' })).element.id
    useEditorStore().selectPanel(0)
  })
  test('V several properties → one undo step; shows the element’s panel', async () => {
    const ed = useEditorStore()
    const before = ed.past.length
    const r = await call('update_element', { id, properties: { fill: null, stroke: '#112233', strokeWidth: 20, rotation: -90 } })
    expect(r.element).toMatchObject({ fill: null, stroke: '#112233', strokeWidth: 20, rotation: 270 })
    expect(r.panel).toBe(2)
    expect(ed.activePanel).toBe(1)
    expect(ed.selectedId).toBe(id)
    expect(ed.past.length).toBe(before + 1)
  })
  test('I invalid property → nothing changed, no undo step, UI errors cleared', async () => {
    const ed = useEditorStore()
    const before = ed.past.length
    const r = await call('update_element', { id, properties: { strokeWidth: 20.01, cornerRadius: 5 } })
    expect(r.fields.strokeWidth).toBe('Enter a value from 0 to 20.')
    expect(ed.findElement(id)).toMatchObject({ cornerRadius: 0 })
    expect(ed.past.length).toBe(before)
    expect(ed.fieldErrors).toEqual({})
  })
  test.each([
    ['empty properties', { properties: {} }, 'properties'],
    ['missing properties', {}, 'properties'],
    ['unknown id', { id: 'nope', properties: { x: 1 } }, 'id'],
    ['missing id', { id: undefined, properties: { x: 1 } }, 'id'],
  ])('I %s → error', async (_, extra, field) => {
    expect((await call('update_element', { id, ...extra })).fields[field]).toBeDefined()
  })
  test('locked element: only {locked:false} accepted (REQ-EDT-11)', async () => {
    await call('update_element', { id, properties: { locked: true } })
    const r = await call('update_element', { id, properties: { x: 1 } })
    expect(r.fields.x).toBe('Unlock the element to change it.')
    expect((await call('delete_element', { id })).ok).toBe(false)
    expect((await call('update_element', { id, properties: { locked: false } })).ok).toBe(true)
  })
  test('V delete_element → removed, undoable', async () => {
    const ed = useEditorStore()
    expect(await call('delete_element', { id })).toMatchObject({ ok: true, deleted: id })
    expect(ed.panelOf(id)).toBe(-1)
    await call('undo')
    expect(ed.panelOf(id)).toBe(1)
  })
  test('I delete_element unknown id', async () => expect((await call('delete_element', { id: 'nope' })).fields.id).toBeDefined())
})

describe('REQ-MCP-03 set_panel_background', () => {
  beforeEach(async () => {
    await openDoc()
  })
  test('V colour', async () => {
    expect((await call('set_panel_background', { panel: 4, color: '#fef3e2' })).ok).toBe(true)
    expect(useEditorStore().panels[3].background).toBe('#fef3e2')
  })
  test.each([
    ['#abc', 'color'],
    ['red', 'color'],
  ])('I colour %s', async (color, field) => {
    const r = await call('set_panel_background', { panel: 1, color })
    expect(r.fields[field]).toBe('Enter a colour like #1a2b3c.')
    expect(useEditorStore().fieldErrors).toEqual({})
  })
  test('I panel 0', async () => expect((await call('set_panel_background', { panel: 0, color: '#000000' })).fields.panel).toBeDefined())
})

describe('REQ-MCP-03/07 update_pamphlet', () => {
  test('V rename + paper size in one undo step', async () => {
    await openDoc()
    const ed = useEditorStore()
    const r = await call('update_pamphlet', { name: ' Renamed ', paperSize: 'A3' })
    expect(r.pamphlet).toMatchObject({ name: 'Renamed', paperSize: 'A3' })
    expect(ed.past).toHaveLength(1)
  })
  test.each([
    ['nothing given', {}],
    ['empty name', { name: '' }],
    ['paperSize A5', { paperSize: 'A5' }],
    ['pageCount on a half-fold', { pageCount: 8 }],
  ])('I %s → error, unchanged', async (_, args) => {
    await openDoc()
    const r = await call('update_pamphlet', args)
    expect(r.ok).toBe(false)
    expect(useEditorStore().pamphlet).toMatchObject({ name: 'Doc', paperSize: 'A4' })
  })
  test.each([4, 68, 10, 8.5])('I booklet pageCount %s', async (pageCount) => {
    await openDoc('booklet', 12)
    expect((await call('update_pamphlet', { pageCount })).fields.pageCount).toBeDefined()
    expect(useEditorStore().panels).toHaveLength(12)
  })
  test('V increase pages without confirmation', async () => {
    await openDoc('booklet', 8)
    const ask = autoConfirm(false)
    expect((await call('update_pamphlet', { pageCount: 12 })).pamphlet.pageCount).toBe(12)
    expect(ask).not.toHaveBeenCalled()
  })
  test.each([
    [true, 8],
    [false, 12],
  ])('removing pages with content asks the user: confirm=%s → %i pages', async (answer, pages) => {
    await openDoc('booklet', 12)
    await call('add_element', { panel: 9, type: 'text' })
    const ask = autoConfirm(answer)
    const r = await call('update_pamphlet', { pageCount: 8 })
    expect(ask).toHaveBeenCalledOnce()
    expect(r.ok).toBe(answer)
    if (!answer) expect(r.error).toMatch(/cancelled/)
    expect(useEditorStore().panels).toHaveLength(pages)
  })
})

describe('REQ-MCP-05 undo / redo', () => {
  test('nothing to undo or redo → changed false', async () => {
    await openDoc()
    expect(await call('undo')).toEqual({ ok: true, changed: false })
    expect(await call('redo')).toEqual({ ok: true, changed: false })
  })
  test('undo then redo a tool change', async () => {
    await openDoc()
    const ed = useEditorStore()
    await call('add_element', { panel: 1, type: 'text' })
    expect(await call('undo')).toEqual({ ok: true, changed: true })
    expect(ed.panels[0].elements).toHaveLength(0)
    expect(await call('redo')).toEqual({ ok: true, changed: true })
    expect(ed.panels[0].elements).toHaveLength(1)
  })
  test('tool changes are auto-saved (REQ-PER-01)', async () => {
    const p = await openDoc()
    await call('add_element', { panel: 1, type: 'text', properties: { text: 'Saved' } })
    await useEditorStore().flushSave()
    expect(useLibraryStore().byId(p.id)!.panels[0].elements[0]).toMatchObject({ text: 'Saved' })
  })
})

describe('REQ-MCP-08 export_pdf', () => {
  let downloaded: { blob: Blob; name: string } | null
  beforeEach(() => {
    downloaded = null
    setRasterizer(async () => ({ bytes: PNG_1PX, format: 'png' }))
    vi.spyOn(files, 'downloadBlob').mockImplementation((blob, name) => void (downloaded = { blob, name }))
  })
  const pageCount = async () => (await PDFDocument.load(new Uint8Array(await downloaded!.blob.arrayBuffer()))).getPageCount()

  test('V defaults on a half-fold → manual, natural flip edge, 2 pages', async () => {
    await openDoc()
    const r = await call('export_pdf')
    expect(r).toMatchObject({ ok: true, fileName: 'Doc.pdf', pages: 2, mode: 'manual', flipEdge: 'short', dpi: 300, foldMarks: true })
    expect(downloaded!.name).toBe('Doc.pdf')
    expect(await pageCount()).toBe(2)
  })
  test('V finisher on an 8-page booklet → 8 reading-order pages', async () => {
    await openDoc('booklet', 8)
    const r = await call('export_pdf', { mode: 'finisher', dpi: 150, foldMarks: false })
    expect(r.pages).toBe(8)
    expect(await pageCount()).toBe(8)
  })
  test('the dialog’s own options are left as they were', async () => {
    await openDoc()
    const ex = useExporterStore()
    await call('export_pdf', { mode: 'finisher', flipEdge: 'long', dpi: 150, foldMarks: false })
    expect(ex).toMatchObject({ mode: 'manual', foldMarks: true, dpi: 300 })
  })
  test.each([
    ['mode fold', { mode: 'fold' }, 'mode'],
    ['flipEdge top', { flipEdge: 'top' }, 'flipEdge'],
    ['dpi 200', { dpi: 200 }, 'dpi'],
    ['foldMarks "yes"', { foldMarks: 'yes' }, 'foldMarks'],
  ])('I %s → error, nothing downloaded', async (_, args, field) => {
    await openDoc()
    expect((await call('export_pdf', args)).fields[field]).toBeDefined()
    expect(downloaded).toBeNull()
  })
  test('export failure → error', async () => {
    await openDoc()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    setRasterizer(async () => {
      throw new Error('boom')
    })
    expect(await call('export_pdf')).toMatchObject({ ok: false, error: 'The PDF export failed.' })
  })
})

describe('REQ-MCP-09 robustness', () => {
  test('unexpected exceptions become an error result', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(useLibraryStore(), 'load').mockRejectedValue(new Error('disk on fire'))
    expect(await call('list_pamphlets')).toEqual({ ok: false, error: 'Unexpected error: disk on fire' })
  })
  test('non-object input is treated as no input', async () => {
    expect((await call('list_templates', 'not json')).ok).toBe(true)
    expect((await call('list_templates', [1, 2])).ok).toBe(true)
  })
  test('after an error the editor stays usable', async () => {
    await openDoc()
    await call('add_element', { panel: 1, type: 'text', properties: { fontSize: 0 } })
    const ed = useEditorStore()
    expect(ed.addElement('rect')).toEqual(expect.any(String))
    expect(ed.batch).toBeNull()
  })
})
