import type { FoldType, Orientation, PaperSize, Size } from './types'

export const PAPER_SIZES: readonly PaperSize[] = ['A4', 'A3']
export const FOLD_TYPES: readonly FoldType[] = ['flat', 'half', 'trifold-letter', 'trifold-z', 'booklet', 'two-up']

/** Portrait dimensions in mm (REQ-FMT-01). */
export const PAPER_MM: Record<PaperSize, Size> = {
  A4: { width: 210, height: 297 },
  A3: { width: 297, height: 420 },
}

export const SAFE_MARGIN_MM = 5
/** Tri-fold letter: the fold-in panel is this much narrower than the others. */
export const FOLD_IN_INSET_MM = 2

export const BOOKLET_MIN_PAGES = 8
export const BOOKLET_MAX_PAGES = 64
export const BOOKLET_DEFAULT_PAGES = 8

export function isPaperSize(v: unknown): v is PaperSize {
  return typeof v === 'string' && (PAPER_SIZES as readonly string[]).includes(v)
}
export function isFoldType(v: unknown): v is FoldType {
  return typeof v === 'string' && (FOLD_TYPES as readonly string[]).includes(v)
}
export function isOrientation(v: unknown): v is Orientation {
  return v === 'portrait' || v === 'landscape'
}

/** Folded formats always use a landscape sheet (assumption A5). */
export function sheetOrientation(fold: FoldType, orientation: Orientation): Orientation {
  return fold === 'flat' ? orientation : 'landscape'
}

export function sheetSize(paper: PaperSize, fold: FoldType, orientation: Orientation): Size {
  const p = PAPER_MM[paper]
  return sheetOrientation(fold, orientation) === 'portrait'
    ? { width: p.width, height: p.height }
    : { width: p.height, height: p.width }
}

/** Number of panels for a fold type (REQ-FMT-02). */
export function panelCount(fold: FoldType, pageCount = BOOKLET_DEFAULT_PAGES): number {
  switch (fold) {
    case 'flat':
    case 'two-up':
      return 2
    case 'half':
      return 4
    case 'trifold-letter':
    case 'trifold-z':
      return 6
    case 'booklet':
      return pageCount
  }
}

export function letterFoldWidths(paper: PaperSize): { full: number; foldIn: number } {
  const L = PAPER_MM[paper].height
  const full = (L + FOLD_IN_INSET_MM) / 3
  return { full, foldIn: full - FOLD_IN_INSET_MM }
}

/** Reading-order index (0-based) of the fold-in panels of a letter fold: inside flap and inside right. */
export const LETTER_FOLD_IN_PANELS = [1, 4] as const

/** Size of the panel at 0-based reading-order index (REQ-FMT-02, table 4.4.1). */
export function panelSize(paper: PaperSize, fold: FoldType, orientation: Orientation, index: number): Size {
  const p = PAPER_MM[paper]
  const L = p.height
  const S = p.width
  switch (fold) {
    case 'flat':
      return sheetSize(paper, fold, orientation)
    case 'half':
    case 'booklet':
    case 'two-up':
      return { width: L / 2, height: S }
    case 'trifold-z':
      return { width: L / 3, height: S }
    case 'trifold-letter': {
      const w = letterFoldWidths(paper)
      return {
        width: (LETTER_FOLD_IN_PANELS as readonly number[]).includes(index) ? w.foldIn : w.full,
        height: S,
      }
    }
  }
}

export type PanelLabel = { key: string; params?: Record<string, number> }

/** Panel names in reading order (REQ-FMT-03, table 4.4.2). Keys are i18n keys under `panels.` */
export function panelLabels(fold: FoldType, count: number): PanelLabel[] {
  switch (fold) {
    case 'flat':
    case 'two-up':
      return [{ key: 'panels.front' }, { key: 'panels.back' }]
    case 'half':
      return ['cover', 'insideLeft', 'insideRight', 'back'].map((k) => ({ key: `panels.${k}` }))
    case 'trifold-letter':
      return ['cover', 'insideFlap', 'insideLeft', 'insideMiddle', 'insideRight', 'back'].map((k) => ({
        key: `panels.${k}`,
      }))
    case 'trifold-z':
      return [
        { key: 'panels.cover' },
        ...[2, 3, 4, 5].map((n) => ({ key: 'panels.panelN', params: { n } })),
        { key: 'panels.back' },
      ]
    case 'booklet':
      return Array.from({ length: count }, (_, i) => {
        if (i === 0) return { key: 'panels.cover' }
        if (i === count - 1) return { key: 'panels.back' }
        return { key: 'panels.pageN', params: { n: i + 1 } }
      })
  }
}

export function paperScaleFactor(from: PaperSize, to: PaperSize): number {
  return PAPER_MM[to].width / PAPER_MM[from].width
}
