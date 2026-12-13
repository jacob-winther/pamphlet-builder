/**
 * WebMCP tool definitions (REQ-MCP-*, table 4.9.1). Each tool is a thin adapter over the same
 * store actions the UI uses, so validation, history and auto-save behave the same.
 * Tool text and error messages are English (A8).
 */
import { naturalFlipEdge } from '@/domain/imposition'
import { BOOKLET_DEFAULT_PAGES, FOLD_TYPES, PAPER_SIZES, SAFE_MARGIN_MM, isPaperSize } from '@/domain/paper'
import type { FlipEdge, Pamphlet, PamphletElement, PrintMode } from '@/domain/types'
import { validateName, validatePageCount, type Validation } from '@/domain/validation'
import { tEn } from '@/i18n'
import { safeFileName } from '@/services/files'
import { useEditorStore } from './editor'
import { DPI_OPTIONS, useExporterStore, type Dpi } from './exporter'
import { useLibraryStore } from './library'
import { TEMPLATE_CATEGORIES, useTemplatesStore } from './templates'

export type ToolArgs = Record<string, unknown>
export type ToolResult = Record<string, unknown>
export type Navigate = (path: string) => Promise<unknown>

export interface ToolSpec {
  name: string
  title: string
  description: string
  inputSchema: Record<string, unknown>
  readOnly: boolean
  run: (args: ToolArgs, ctx: ToolContext) => Promise<ToolResult> | ToolResult
}

export interface ToolContext {
  /** Router navigation; null in unit tests, where the editor is opened directly. */
  navigate: Navigate | null
}

/** A failure reported to the agent as `{ok: false, error, fields?}` (REQ-MCP-03). */
export class ToolError extends Error {
  constructor(
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message)
  }
}

export const ADD_ELEMENT_TYPES = ['text', 'rect', 'ellipse', 'line', 'qr', 'table'] as const
const PRINT_MODES: PrintMode[] = ['manual', 'finisher']
const FLIP_EDGES: FlipEdge[] = ['short', 'long']
const OPEN_TIMEOUT_MS = 3000

/* ------------------------------ helpers ------------------------------ */

type FieldError = Extract<Validation, { valid: false }>
const message = (v: FieldError) => tEn(v.error, v.params)
const toFields = (errs: Record<string, FieldError>) => Object.fromEntries(Object.entries(errs).map(([k, v]) => [k, message(v)]))
const one = (field: string, text: string) => new ToolError(text, { [field]: text })

function requireDoc() {
  const ed = useEditorStore()
  if (!ed.pamphlet) throw new ToolError('No pamphlet is open. Call open_pamphlet (or create_pamphlet) first.')
  return ed
}

function panelIndex(value: unknown): number {
  const n = useEditorStore().panels.length
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > n)
    throw one('panel', `panel must be a whole number from 1 to ${n}.`)
  return value - 1
}

function requireString(args: ToolArgs, key: string): string {
  const v = args[key]
  if (typeof v !== 'string' || v.length === 0) throw one(key, `${key} is required and must be a string.`)
  return v
}

function optionalEnum<T extends string | number>(args: ToolArgs, key: string, allowed: readonly T[]): T | undefined {
  const v = args[key]
  if (v === undefined || v === null) return undefined
  if (!(allowed as readonly unknown[]).includes(v)) throw one(key, `${key} must be one of: ${allowed.join(', ')}.`)
  return v as T
}

function properties(args: ToolArgs, required: boolean): Record<string, unknown> {
  const v = args.properties
  if (v === undefined && !required) return {}
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw one('properties', 'properties must be an object.')
  if (required && Object.keys(v).length === 0) throw one('properties', 'properties must name at least one property.')
  return v as Record<string, unknown>
}

function findElementPanel(id: string): number {
  const i = useEditorStore().panelOf(id)
  if (i < 0) throw one('id', `No element with id "${id}" in the open pamphlet.`)
  return i
}

/** Element as returned to agents: image data is never sent (REQ-MCP-04). */
function elementOut(el: PamphletElement | undefined | null) {
  if (!el) return null
  return el.type === 'image' ? { ...el, src: '[image]' } : { ...el }
}

function summary(p: Pamphlet) {
  return {
    id: p.id,
    name: p.name,
    paperSize: p.paperSize,
    foldType: p.foldType,
    orientation: p.orientation,
    pageCount: p.panels.length,
    updatedAt: new Date(p.updatedAt).toISOString(),
  }
}

/** Collect and clear the editor's field errors, so an agent's mistake is not shown in the UI. */
function takeFieldErrors(): Record<string, FieldError> {
  const ed = useEditorStore()
  const errs = { ...ed.fieldErrors }
  ed.fieldErrors = {}
  return errs
}

async function until(cond: () => boolean, timeoutMs: number) {
  const end = Date.now() + timeoutMs
  while (!cond() && Date.now() < end) await new Promise((r) => setTimeout(r, 10))
}

/** REQ-MCP-06: show the pamphlet in the editor and wait until it is loaded. */
async function openInEditor(id: string, ctx: ToolContext) {
  const ed = useEditorStore()
  if (ctx.navigate) {
    await ctx.navigate(`/edit/${id}`)
    await until(() => ed.pamphlet?.id === id, OPEN_TIMEOUT_MS)
  }
  if (ed.pamphlet?.id !== id && !(await ed.open(id))) throw one('id', `No pamphlet with id "${id}".`)
}

/* ------------------------------ schemas ------------------------------ */

const COLOR = { type: 'string', pattern: '^#[0-9a-fA-F]{6}$', description: '6-digit hex colour, e.g. #1a2b3c' }
const FONT = { type: 'string', enum: ['sans', 'serif', 'mono', 'rounded', 'condensed', 'display'] }
const ELEMENT_PROPERTIES = {
  type: 'object',
  additionalProperties: false,
  description:
    'Element properties. Geometry in mm from the panel top-left. Only properties of the element type apply: ' +
    'text (text, fontFamily, fontSize, color, bold, italic, underline, align, lineHeight, listStyle), ' +
    'shapes (fill, stroke, strokeWidth, cornerRadius, opacity), qr (data, errorCorrection, foreground, background), ' +
    'table (rows, headerRow, fontFamily, fontSize, color, borderColor, headerBackground). Any element: x, y, width, height, rotation, locked.',
  properties: {
    x: { type: 'number', minimum: -1000, maximum: 1000 },
    y: { type: 'number', minimum: -1000, maximum: 1000 },
    width: { type: 'number', minimum: 1, maximum: 1000 },
    height: { type: 'number', minimum: 1, maximum: 1000 },
    rotation: { type: 'number', description: 'Degrees clockwise; normalised to [0, 360).' },
    locked: { type: 'boolean' },
    text: { type: 'string', description: 'Multi-line text. With listStyle bullet/numbered, one item per line.' },
    fontFamily: FONT,
    fontSize: { type: 'number', minimum: 4, maximum: 200, description: 'Points.' },
    color: COLOR,
    bold: { type: 'boolean' },
    italic: { type: 'boolean' },
    underline: { type: 'boolean' },
    align: { type: 'string', enum: ['left', 'center', 'right', 'justify'] },
    lineHeight: { type: 'number', minimum: 0.8, maximum: 3 },
    listStyle: { type: 'string', enum: ['none', 'bullet', 'numbered'] },
    fill: { type: ['string', 'null'], description: 'Hex colour, or null for no fill.' },
    stroke: COLOR,
    strokeWidth: { type: 'number', minimum: 0, maximum: 20 },
    cornerRadius: { type: 'number', minimum: 0, maximum: 50 },
    opacity: { type: 'number', minimum: 0, maximum: 1 },
    fit: { type: 'string', enum: ['cover', 'contain'] },
    data: { type: 'string', description: 'QR code content, e.g. a URL.' },
    errorCorrection: { type: 'string', enum: ['L', 'M', 'Q', 'H'] },
    foreground: COLOR,
    background: COLOR,
    rows: {
      type: 'array',
      minItems: 1,
      maxItems: 30,
      items: { type: 'array', minItems: 1, maxItems: 10, items: { type: 'string' } },
      description: 'Table cells, row by row. All rows must have the same number of cells.',
    },
    headerRow: { type: 'boolean' },
    borderColor: COLOR,
    headerBackground: COLOR,
  },
}
const NO_INPUT = { type: 'object', properties: {}, additionalProperties: false }

/* ------------------------------ tools ------------------------------ */

export const TOOL_SPECS: ToolSpec[] = [
  {
    name: 'list_pamphlets',
    title: 'List pamphlets',
    description: 'List every pamphlet saved in this browser, newest change first.',
    inputSchema: NO_INPUT,
    readOnly: true,
    async run() {
      const lib = useLibraryStore()
      await lib.load()
      return { pamphlets: lib.sorted.map(summary) }
    },
  },
  {
    name: 'list_templates',
    title: 'List templates',
    description:
      'List the built-in and custom pamphlet templates. Use a template id with create_pamphlet. ' +
      'A template fixes fold type, orientation and page count.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        category: { type: 'string', enum: TEMPLATE_CATEGORIES },
        foldType: { type: 'string', enum: FOLD_TYPES },
      },
    },
    readOnly: true,
    async run(args) {
      const category = optionalEnum(args, 'category', TEMPLATE_CATEGORIES)
      const foldType = optionalEnum(args, 'foldType', FOLD_TYPES)
      const tpl = useTemplatesStore()
      await tpl.load()
      const templates = tpl.all.filter((t) => (!category || t.category === category) && (!foldType || t.foldType === foldType))
      return { templates }
    },
  },
  {
    name: 'create_pamphlet',
    title: 'Create pamphlet',
    description:
      'Create a pamphlet, blank or from a template, and open it in the editor. Fold types: flat (front and back), ' +
      'half (4 panels), trifold-letter and trifold-z (6 panels), booklet (pageCount pages, multiple of 4, 8 to 64), ' +
      'two-up (front and back of a half-sheet pamphlet, printed twice per sheet and cut apart). ' +
      'Orientation applies to flat only.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['name'],
      properties: {
        name: { type: 'string', minLength: 1, maxLength: 100 },
        paperSize: { type: 'string', enum: PAPER_SIZES, default: 'A4' },
        foldType: { type: 'string', enum: FOLD_TYPES, default: 'half' },
        orientation: { type: 'string', enum: ['portrait', 'landscape'], default: 'portrait' },
        pageCount: { type: 'integer', minimum: 8, maximum: 64, multipleOf: 4, default: 8 },
        templateId: { type: 'string', description: 'Id from list_templates.' },
      },
    },
    readOnly: false,
    async run(args, ctx) {
      const lib = useLibraryStore()
      await Promise.all([lib.load(), useTemplatesStore().load()])
      if (args.templateId !== undefined && typeof args.templateId !== 'string') throw one('templateId', 'templateId must be a string.')
      const r = await lib.create({
        name: args.name as string,
        paperSize: (args.paperSize ?? 'A4') as Pamphlet['paperSize'],
        foldType: (args.foldType ?? 'half') as Pamphlet['foldType'],
        orientation: (args.orientation ?? 'portrait') as Pamphlet['orientation'],
        pageCount: (args.pageCount ?? BOOKLET_DEFAULT_PAGES) as number,
        templateId: (args.templateId as string | undefined) ?? null,
      })
      if (!r.ok) throw new ToolError('Invalid input; no pamphlet was created.', toFields(r.errors))
      await openInEditor(r.id, ctx)
      return { pamphlet: summary(useEditorStore().pamphlet!) }
    },
  },
  {
    name: 'open_pamphlet',
    title: 'Open pamphlet',
    description: 'Open a saved pamphlet (id from list_pamphlets) in the editor, so the document tools work on it.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['id'], properties: { id: { type: 'string' } } },
    readOnly: false,
    async run(args, ctx) {
      const id = requireString(args, 'id')
      const lib = useLibraryStore()
      await lib.load()
      if (!lib.byId(id)) throw one('id', `No pamphlet with id "${id}".`)
      await openInEditor(id, ctx)
      return { pamphlet: summary(useEditorStore().pamphlet!) }
    },
  },
  {
    name: 'get_pamphlet',
    title: 'Read the open pamphlet',
    description:
      'Read the open pamphlet: format, and every panel (1-based, in reading order) with its size in mm, background ' +
      'and elements with all their properties. Image data is replaced by "[image]".',
    inputSchema: NO_INPUT,
    readOnly: true,
    run() {
      const ed = requireDoc()
      const p = ed.pamphlet!
      return {
        pamphlet: summary(p),
        units: { length: 'mm', fontSize: 'pt' },
        safeMarginMm: SAFE_MARGIN_MM,
        activePanel: ed.activePanel + 1,
        selectedElementId: ed.selectedId,
        panels: p.panels.map((panel, i) => ({
          panel: i + 1,
          label: tEn(ed.labels[i].key, ed.labels[i].params),
          width: ed.panelSizes[i].width,
          height: ed.panelSizes[i].height,
          background: panel.background,
          elements: panel.elements.map(elementOut),
        })),
      }
    },
  },
  {
    name: 'add_element',
    title: 'Add element',
    description:
      'Add a text box, rectangle, ellipse, line, QR code or table to a panel of the open pamphlet. It starts centred; ' +
      'properties then override the defaults. Images cannot be added by agents. Returns the element with its id.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['panel', 'type'],
      properties: {
        panel: { type: 'integer', minimum: 1, description: 'Panel number, 1-based, in reading order.' },
        type: { type: 'string', enum: ADD_ELEMENT_TYPES },
        properties: ELEMENT_PROPERTIES,
      },
    },
    readOnly: false,
    run(args) {
      const ed = requireDoc()
      const idx = panelIndex(args.panel)
      const type = args.type
      if (!(ADD_ELEMENT_TYPES as readonly unknown[]).includes(type))
        throw one('type', `type must be one of: ${ADD_ELEMENT_TYPES.join(', ')}. Images can only be added by the user.`)
      const props = properties(args, false)
      ed.selectPanel(idx)
      let errors: Record<string, FieldError> = {}
      const id = ed.transaction(
        () => {
          const newId = ed.addElement(type as (typeof ADD_ELEMENT_TYPES)[number])
          if (newId && Object.keys(props).length > 0 && !ed.updateElement(newId, props)) {
            errors = takeFieldErrors()
            return null
          }
          return newId
        },
        (r) => r !== null,
      )
      if (!id) throw new ToolError('Invalid properties; nothing was added.', toFields(errors))
      ed.select(id)
      return { panel: idx + 1, element: elementOut(ed.findElement(id)) }
    },
  },
  {
    name: 'update_element',
    title: 'Update element',
    description: 'Change properties of an element in the open pamphlet. Locked elements accept only {locked: false}.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['id', 'properties'],
      properties: { id: { type: 'string' }, properties: ELEMENT_PROPERTIES },
    },
    readOnly: false,
    run(args) {
      const ed = requireDoc()
      const id = requireString(args, 'id')
      const pi = findElementPanel(id)
      const props = properties(args, true)
      if (ed.activePanel !== pi) ed.selectPanel(pi)
      ed.select(id)
      const ok = ed.transaction(() => ed.updateElement(id, props))
      if (!ok) throw new ToolError('Invalid properties; nothing was changed.', toFields(takeFieldErrors()))
      return { panel: pi + 1, element: elementOut(ed.findElement(id)) }
    },
  },
  {
    name: 'delete_element',
    title: 'Delete element',
    description: 'Delete an element from the open pamphlet. The user can undo it.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['id'], properties: { id: { type: 'string' } } },
    readOnly: false,
    run(args) {
      const ed = requireDoc()
      const id = requireString(args, 'id')
      const pi = findElementPanel(id)
      if (ed.activePanel !== pi) ed.selectPanel(pi)
      ed.select(id)
      if (!ed.deleteSelected()) throw one('id', tEn('validation.locked'))
      return { deleted: id }
    },
  },
  {
    name: 'set_panel_background',
    title: 'Set panel background',
    description: 'Set the background colour of a panel of the open pamphlet.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['panel', 'color'],
      properties: { panel: { type: 'integer', minimum: 1 }, color: COLOR },
    },
    readOnly: false,
    run(args) {
      const ed = requireDoc()
      const idx = panelIndex(args.panel)
      ed.selectPanel(idx)
      if (!ed.setPanelBackground(args.color as string)) {
        const e = takeFieldErrors().panelBackground
        throw one('color', e ? message(e) : 'Invalid colour.')
      }
      return { panel: idx + 1, background: args.color }
    },
  },
  {
    name: 'update_pamphlet',
    title: 'Update pamphlet',
    description:
      'Rename the open pamphlet, change its paper size (content is scaled), or change a booklet’s page count ' +
      '(multiple of 4, 8 to 64; pages are added or removed before the back cover, and the user is asked before ' +
      'pages with content are removed). Fold type and orientation cannot be changed.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        name: { type: 'string', minLength: 1, maxLength: 100 },
        paperSize: { type: 'string', enum: PAPER_SIZES },
        pageCount: { type: 'integer', minimum: 8, maximum: 64, multipleOf: 4 },
      },
    },
    readOnly: false,
    async run(args) {
      const ed = requireDoc()
      const p = ed.pamphlet!
      const has = (k: string) => args[k] !== undefined
      if (!has('name') && !has('paperSize') && !has('pageCount'))
        throw new ToolError('Give at least one of name, paperSize or pageCount.')
      const errors: Record<string, string> = {}
      if (has('name')) {
        const v = validateName(args.name)
        if (!v.valid) errors.name = message(v)
      }
      if (has('paperSize') && !isPaperSize(args.paperSize)) errors.paperSize = `paperSize must be one of: ${PAPER_SIZES.join(', ')}.`
      if (has('pageCount')) {
        if (p.foldType !== 'booklet') errors.pageCount = 'pageCount can only be changed for booklets.'
        else {
          const v = validatePageCount(args.pageCount)
          if (!v.valid) errors.pageCount = message(v)
        }
      }
      if (Object.keys(errors).length > 0) throw new ToolError('Invalid input; nothing was changed.', errors)
      const pages = args.pageCount as number | undefined
      if (pages !== undefined && !(await ed.confirmPageCount(pages)))
        throw new ToolError('The user cancelled removing pages with content; nothing was changed.')
      ed.transaction(() => {
        if (has('name')) ed.rename(args.name as string)
        if (has('paperSize')) ed.changePaperSize(args.paperSize as Pamphlet['paperSize'])
        if (pages !== undefined) ed.applyPageCount(pages)
        return true
      })
      return { pamphlet: summary(ed.pamphlet!) }
    },
  },
  {
    name: 'undo',
    title: 'Undo',
    description: 'Undo the last change to the open pamphlet (by the user or an agent).',
    inputSchema: NO_INPUT,
    readOnly: false,
    run() {
      const ed = requireDoc()
      const changed = ed.canUndo
      ed.undo()
      return { changed }
    },
  },
  {
    name: 'redo',
    title: 'Redo',
    description: 'Redo the last undone change to the open pamphlet.',
    inputSchema: NO_INPUT,
    readOnly: false,
    run() {
      const ed = requireDoc()
      const changed = ed.canRedo
      ed.redo()
      return { changed }
    },
  },
  {
    name: 'export_pdf',
    title: 'Export PDF',
    description:
      'Export the open pamphlet as a print-ready PDF and download it. mode "manual": sheets imposed for folding by ' +
      'hand on any duplex printer; "finisher": reading-order pages for a printer that folds or makes booklets. ' +
      'flipEdge defaults to the natural edge of the sheet.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        mode: { type: 'string', enum: PRINT_MODES, default: 'manual' },
        flipEdge: { type: 'string', enum: FLIP_EDGES },
        dpi: { type: 'integer', enum: [...DPI_OPTIONS], default: 300 },
        foldMarks: { type: 'boolean', default: true },
      },
    },
    readOnly: false,
    async run(args) {
      const ed = requireDoc()
      const p = ed.pamphlet!
      const mode = optionalEnum(args, 'mode', PRINT_MODES) ?? 'manual'
      const flipEdge = optionalEnum(args, 'flipEdge', FLIP_EDGES) ?? naturalFlipEdge(p.foldType, p.orientation)
      const dpi = optionalEnum<number>(args, 'dpi', DPI_OPTIONS) ?? 300
      if (args.foldMarks !== undefined && typeof args.foldMarks !== 'boolean') throw one('foldMarks', 'foldMarks must be true or false.')
      const foldMarks = (args.foldMarks as boolean | undefined) ?? true
      const ex = useExporterStore()
      if (ex.running) throw new ToolError('An export is already running.')
      const previous = { mode: ex.mode, flipEdge: ex.flipEdge, foldMarks: ex.foldMarks, dpi: ex.dpi }
      ex.setOptions({ mode, flipEdge, foldMarks, dpi: dpi as Dpi })
      const pages = ex.pages.length
      try {
        if (!(await ex.exportPdf())) throw new ToolError('The PDF export failed.')
      } finally {
        ex.setOptions(previous)
      }
      return { fileName: `${safeFileName(p.name)}.pdf`, pages, mode, flipEdge, dpi, foldMarks }
    },
  },
]

export const READ_ONLY_TOOLS = TOOL_SPECS.filter((t) => t.readOnly).map((t) => t.name)
