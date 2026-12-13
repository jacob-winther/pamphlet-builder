import { newId } from './ids'
import { BOOKLET_DEFAULT_PAGES, panelCount, paperScaleFactor } from './paper'
import { round2 } from './geometry'
import {
  SCHEMA_VERSION,
  type FoldType,
  type ImageElement,
  type Orientation,
  type Pamphlet,
  type PamphletElement,
  type Panel,
  type PaperSize,
  type QrElement,
  type ShapeElement,
  type ShapeKind,
  type Size,
  type TableElement,
  type TextElement,
} from './types'
import { NAME_MAX } from './validation'

export interface NewPamphletOptions {
  name: string
  paperSize: PaperSize
  foldType: FoldType
  orientation?: Orientation
  pageCount?: number
}

export function blankPanel(): Panel {
  return { id: newId('panel'), background: '#ffffff', elements: [] }
}

export function createBlankPamphlet(opts: NewPamphletOptions, now = Date.now()): Pamphlet {
  const count = panelCount(opts.foldType, opts.pageCount ?? BOOKLET_DEFAULT_PAGES)
  return {
    schemaVersion: SCHEMA_VERSION,
    id: newId('pamphlet'),
    name: opts.name.trim(),
    paperSize: opts.paperSize,
    foldType: opts.foldType,
    orientation: opts.foldType === 'flat' ? (opts.orientation ?? 'portrait') : 'portrait',
    panels: Array.from({ length: count }, blankPanel),
    createdAt: now,
    updatedAt: now,
  }
}

export type NewElementKind = 'text' | 'image' | 'rect' | 'ellipse' | 'line' | 'qr' | 'table'

const centred = (panel: Size, width: number, height: number) => ({
  x: round2((panel.width - width) / 2),
  y: round2((panel.height - height) / 2),
  width,
  height,
  rotation: 0,
  locked: false,
})

export const PLACEHOLDER_IMAGE =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100"><rect width="160" height="100" fill="#dfe6e3"/><path d="M0 100 L55 45 L90 80 L115 58 L160 100Z" fill="#a9bbb4"/><circle cx="118" cy="30" r="12" fill="#c3d1cb"/></svg>',
  )

/** Default element of a kind, centred on the panel (REQ-EDT-04). */
export function createElement(kind: NewElementKind, panel: Size): PamphletElement {
  const w = Math.min(80, panel.width * 0.6)
  switch (kind) {
    case 'text':
      return {
        id: newId('el'),
        type: 'text',
        ...centred(panel, w, 20),
        text: 'Text',
        fontFamily: 'sans',
        fontSize: 14,
        color: '#222222',
        bold: false,
        italic: false,
        underline: false,
        align: 'left',
        lineHeight: 1.3,
        listStyle: 'none',
      } satisfies TextElement
    case 'image':
      return {
        id: newId('el'),
        type: 'image',
        ...centred(panel, w, round2(w * 0.625)),
        src: PLACEHOLDER_IMAGE,
        fit: 'cover',
        opacity: 1,
        cornerRadius: 0,
      } satisfies ImageElement
    case 'rect':
    case 'ellipse':
    case 'line':
      return createShape(kind, panel, w)
    case 'qr':
      return {
        id: newId('el'),
        type: 'qr',
        ...centred(panel, 30, 30),
        data: 'https://example.com',
        errorCorrection: 'M',
        foreground: '#000000',
        background: '#ffffff',
      } satisfies QrElement
    case 'table':
      return {
        id: newId('el'),
        type: 'table',
        ...centred(panel, w, 30),
        rows: [
          ['Item', 'Price'],
          ['', ''],
          ['', ''],
        ],
        headerRow: true,
        fontFamily: 'sans',
        fontSize: 10,
        color: '#222222',
        borderColor: '#999999',
        headerBackground: '#eeeeee',
      } satisfies TableElement
  }
}

function createShape(shape: ShapeKind, panel: Size, w: number): ShapeElement {
  const isLine = shape === 'line'
  return {
    id: newId('el'),
    type: 'shape',
    ...centred(panel, w, isLine ? 2 : 40),
    shape,
    fill: isLine ? null : '#2f5d50',
    stroke: '#222222',
    strokeWidth: isLine ? 0.5 : 0,
    cornerRadius: 0,
    opacity: 1,
  }
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

export function cloneElement(el: PamphletElement, offset = 0): PamphletElement {
  return { ...clone(el), id: newId('el'), x: round2(el.x + offset), y: round2(el.y + offset) }
}

export function clonePanels(panels: Panel[]): Panel[] {
  return panels.map((p) => ({
    id: newId('panel'),
    background: p.background,
    elements: p.elements.map((e) => cloneElement(e)),
  }))
}

/** Deep copy with fresh ids (REQ-LIB-06, REQ-LIB-09). */
export function clonePamphlet(p: Pamphlet, overrides: Partial<Pamphlet> = {}, now = Date.now()): Pamphlet {
  return { ...clone(p), id: newId('pamphlet'), panels: clonePanels(p.panels), createdAt: now, updatedAt: now, ...overrides }
}

export function copyName(prefix: string, name: string): string {
  return `${prefix} ${name}`.slice(0, NAME_MAX)
}

export function scaleElement(el: PamphletElement, f: number): PamphletElement {
  const s = { ...el, x: round2(el.x * f), y: round2(el.y * f), width: round2(el.width * f), height: round2(el.height * f) }
  switch (s.type) {
    case 'text':
      return { ...s, fontSize: round2(s.fontSize * f) }
    case 'table':
      return { ...s, fontSize: round2(s.fontSize * f) }
    case 'shape':
      return { ...s, strokeWidth: round2(s.strokeWidth * f), cornerRadius: round2(s.cornerRadius * f) }
    case 'image':
      return { ...s, cornerRadius: round2(s.cornerRadius * f) }
    default:
      return s
  }
}

export function scalePanels(panels: Panel[], from: PaperSize, to: PaperSize): Panel[] {
  if (from === to) return panels
  const f = paperScaleFactor(from, to)
  return panels.map((p) => ({ ...p, elements: p.elements.map((e) => scaleElement(e, f)) }))
}

/** REQ-FMT-04 */
export function changePaperSize(p: Pamphlet, to: PaperSize): Pamphlet {
  return { ...p, paperSize: to, panels: scalePanels(p.panels, p.paperSize, to) }
}

/** REQ-FMT-05: add/remove pages directly before the back cover. */
export function resizeBooklet(panels: Panel[], newCount: number): Panel[] {
  const cur = panels.length
  if (newCount === cur) return panels
  const back = panels[cur - 1]
  const body = panels.slice(0, cur - 1)
  if (newCount > cur) {
    return [...body, ...Array.from({ length: newCount - cur }, blankPanel), back]
  }
  return [...body.slice(0, newCount - 1), back]
}

/** Panels that resizeBooklet would remove and that contain elements. */
export function removedPagesWithContent(panels: Panel[], newCount: number): number[] {
  if (newCount >= panels.length) return []
  const removed: number[] = []
  for (let i = newCount - 1; i < panels.length - 1; i++) if (panels[i].elements.length > 0) removed.push(i)
  return removed
}
