import { panelCount, sheetOrientation, sheetSize, panelSize } from './paper'
import type { FlipEdge, FoldType, Orientation, PaperSize, PrintMode } from './types'

export interface Slot {
  /** 0-based reading-order panel index. */
  panelIndex: number
  x: number
  y: number
  width: number
  height: number
  /** True when the panel is drawn upside down (back side, mismatched flip edge). */
  rotated: boolean
}

export interface OutputPage {
  sheet: number
  side: 'front' | 'back'
  width: number
  height: number
  slots: Slot[]
  /** x positions (mm, page coordinates) of fold lines. */
  foldLines: number[]
}

export interface ImpositionParams {
  paperSize: PaperSize
  foldType: FoldType
  orientation: Orientation
  pageCount: number
  mode: PrintMode
  flipEdge: FlipEdge
}

/** Default flip edge (REQ-EXP-04): short for landscape sheets, long for portrait sheets. */
export function naturalFlipEdge(fold: FoldType, orientation: Orientation): FlipEdge {
  return sheetOrientation(fold, orientation) === 'landscape' ? 'short' : 'long'
}

/** Whether back sides must be rotated 180° for the chosen flip edge. */
export function backSideRotated(fold: FoldType, orientation: Orientation, flip: FlipEdge): boolean {
  return flip !== naturalFlipEdge(fold, orientation)
}

/** Booklet printer mode yields reading-order pages only for these folds (REQ-EXP-03). */
export function finisherUsesReadingOrder(fold: FoldType): boolean {
  return fold === 'half' || fold === 'booklet'
}

/** Front/back panel order per sheet, left to right, as 0-based indices (REQ-EXP-02, table 4.8.1). */
export function sheetSideOrder(fold: FoldType, count: number): Array<{ front: number[]; back: number[] }> {
  switch (fold) {
    case 'flat':
      return [{ front: [0], back: [1] }]
    case 'two-up':
      // Two copies of the same pamphlet; the "fold line" between them is the cut line.
      return [{ front: [0, 0], back: [1, 1] }]
    case 'half':
      return [{ front: [3, 0], back: [1, 2] }]
    case 'trifold-letter':
      return [{ front: [1, 5, 0], back: [2, 3, 4] }]
    case 'trifold-z':
      return [{ front: [0, 1, 2], back: [5, 4, 3] }]
    case 'booklet': {
      const sheets = count / 4
      return Array.from({ length: sheets }, (_, i) => ({
        // 1-based: front [n-2i, 1+2i], back [2+2i, n-1-2i]; converted to 0-based.
        front: [count - 2 * i - 1, 2 * i],
        back: [2 * i + 1, count - 2 * i - 2],
      }))
    }
  }
}

function layoutSide(
  params: ImpositionParams,
  order: number[],
  sheet: number,
  side: 'front' | 'back',
  rotate: boolean,
): OutputPage {
  const { paperSize, foldType, orientation } = params
  const size = sheetSize(paperSize, foldType, orientation)
  let x = 0
  let slots: Slot[] = order.map((panelIndex) => {
    const ps = panelSize(paperSize, foldType, orientation, panelIndex)
    const slot: Slot = { panelIndex, x, y: 0, width: ps.width, height: ps.height, rotated: false }
    x += ps.width
    return slot
  })
  let foldLines = slots.slice(0, -1).map((s) => s.x + s.width)
  if (rotate) {
    slots = slots.map((s) => ({
      ...s,
      x: size.width - s.x - s.width,
      y: size.height - s.y - s.height,
      rotated: true,
    }))
    foldLines = foldLines.map((f) => size.width - f).sort((a, b) => a - b)
  }
  return { sheet, side, width: size.width, height: size.height, slots, foldLines }
}

/** Compute the output pages of a PDF export (REQ-EXP-02..04). */
export function impose(params: ImpositionParams): OutputPage[] {
  const { foldType, orientation, paperSize, mode, flipEdge } = params
  const count = panelCount(foldType, params.pageCount)

  if (mode === 'finisher' && finisherUsesReadingOrder(foldType)) {
    return Array.from({ length: count }, (_, i) => {
      const ps = panelSize(paperSize, foldType, orientation, i)
      return {
        sheet: Math.floor(i / 2),
        side: i % 2 === 0 ? ('front' as const) : ('back' as const),
        width: ps.width,
        height: ps.height,
        slots: [{ panelIndex: i, x: 0, y: 0, width: ps.width, height: ps.height, rotated: false }],
        foldLines: [],
      }
    })
  }

  const rotate = backSideRotated(foldType, orientation, flipEdge)
  const pages: OutputPage[] = []
  sheetSideOrder(foldType, count).forEach((s, sheet) => {
    pages.push(layoutSide(params, s.front, sheet, 'front', false))
    pages.push(layoutSide(params, s.back, sheet, 'back', rotate))
  })
  return pages
}

