export type PaperSize = 'A4' | 'A3'
/** `two-up`: two identical flat pamphlets side by side on one sheet, cut apart after printing (REQ-FMT-02). */
export type FoldType = 'flat' | 'half' | 'trifold-letter' | 'trifold-z' | 'booklet' | 'two-up'
export type Orientation = 'portrait' | 'landscape'
export type Locale = 'en' | 'da'

export interface Size {
  width: number
  height: number
}

export type ElementType = 'text' | 'image' | 'shape' | 'qr' | 'table'
export type FontFamily = 'sans' | 'serif' | 'mono' | 'rounded' | 'condensed' | 'display'
export type TextAlign = 'left' | 'center' | 'right' | 'justify'
export type ListStyle = 'none' | 'bullet' | 'numbered'
export type ShapeKind = 'rect' | 'ellipse' | 'line'
export type QrErrorCorrection = 'L' | 'M' | 'Q' | 'H'
export type ImageFit = 'cover' | 'contain'

/** All geometry is in millimetres, relative to the panel's top-left corner. */
export interface BaseElement {
  id: string
  type: ElementType
  x: number
  y: number
  width: number
  height: number
  /** Degrees, normalised to [0, 360). */
  rotation: number
  locked: boolean
}

export interface TextElement extends BaseElement {
  type: 'text'
  text: string
  fontFamily: FontFamily
  /** Points. */
  fontSize: number
  color: string
  bold: boolean
  italic: boolean
  underline: boolean
  align: TextAlign
  lineHeight: number
  listStyle: ListStyle
}

export interface ImageElement extends BaseElement {
  type: 'image'
  src: string
  fit: ImageFit
  /** 0..1 */
  opacity: number
  cornerRadius: number
}

export interface ShapeElement extends BaseElement {
  type: 'shape'
  shape: ShapeKind
  /** Hex colour or null for no fill. */
  fill: string | null
  stroke: string
  strokeWidth: number
  cornerRadius: number
  opacity: number
}

export interface QrElement extends BaseElement {
  type: 'qr'
  data: string
  errorCorrection: QrErrorCorrection
  foreground: string
  background: string
}

export interface TableElement extends BaseElement {
  type: 'table'
  rows: string[][]
  headerRow: boolean
  fontFamily: FontFamily
  fontSize: number
  color: string
  borderColor: string
  headerBackground: string
}

export type PamphletElement = TextElement | ImageElement | ShapeElement | QrElement | TableElement

export interface Panel {
  id: string
  background: string
  elements: PamphletElement[]
}

export const SCHEMA_VERSION = 1

export interface Pamphlet {
  schemaVersion: number
  id: string
  name: string
  paperSize: PaperSize
  foldType: FoldType
  orientation: Orientation
  panels: Panel[]
  createdAt: number
  updatedAt: number
}

export type TemplateCategory = 'business' | 'events' | 'restaurant' | 'community' | 'church' | 'custom'

export interface CustomTemplate {
  schemaVersion: number
  id: string
  name: string
  category: 'custom'
  paperSize: PaperSize
  foldType: FoldType
  orientation: Orientation
  panels: Panel[]
  createdAt: number
}

/** Uniform view of built-in and custom templates for the gallery. */
export interface TemplateSummary {
  id: string
  name: string
  description: string
  category: TemplateCategory
  foldType: FoldType
  orientation: Orientation
  pageCount: number
  builtIn: boolean
}

export type PrintMode = 'manual' | 'finisher'
export type FlipEdge = 'short' | 'long'
