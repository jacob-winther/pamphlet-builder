import { BOOKLET_MAX_PAGES, BOOKLET_MIN_PAGES } from './paper'
import { qrFits } from './qr'
import type { QrErrorCorrection } from './types'

/** A validation result. `error` is an i18n key, `params` its interpolation values. */
export type Validation = { valid: true } | { valid: false; error: string; params?: Record<string, number | string> }

const ok: Validation = { valid: true }
const fail = (error: string, params?: Record<string, number | string>): Validation => ({ valid: false, error, params })

export const NAME_MAX = 100
export const FONT_MIN = 4
export const FONT_MAX = 200
export const LINE_HEIGHT_MIN = 0.8
export const LINE_HEIGHT_MAX = 3
export const STROKE_MAX = 20
export const RADIUS_MAX = 50
export const TABLE_MAX_ROWS = 30
export const TABLE_MAX_COLS = 10
export const IMAGE_MAX_BYTES = 10 * 1024 * 1024
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const
export const DIMENSION_MAX = 1000
export const POSITION_LIMIT = 1000

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** REQ-LIB-03 */
export function validateName(name: unknown): Validation {
  if (typeof name !== 'string') return fail('validation.nameRequired')
  const t = name.trim()
  if (t.length === 0) return fail('validation.nameRequired')
  if (t.length > NAME_MAX) return fail('validation.nameTooLong', { max: NAME_MAX })
  return ok
}

/** REQ-LIB-04 */
export function validatePageCount(n: unknown): Validation {
  if (!isNum(n) || !Number.isInteger(n)) return fail('validation.pageCountInteger')
  if (n < BOOKLET_MIN_PAGES || n > BOOKLET_MAX_PAGES)
    return fail('validation.pageCountRange', { min: BOOKLET_MIN_PAGES, max: BOOKLET_MAX_PAGES })
  if (n % 4 !== 0) return fail('validation.pageCountMultiple')
  return ok
}

export function validateRange(v: unknown, min: number, max: number): Validation {
  if (!isNum(v)) return fail('validation.number')
  if (v < min || v > max) return fail('validation.range', { min, max })
  return ok
}

export const validateFontSize = (v: unknown) => validateRange(v, FONT_MIN, FONT_MAX)
export const validateLineHeight = (v: unknown) => validateRange(v, LINE_HEIGHT_MIN, LINE_HEIGHT_MAX)
export const validateStrokeWidth = (v: unknown) => validateRange(v, 0, STROKE_MAX)
export const validateCornerRadius = (v: unknown) => validateRange(v, 0, RADIUS_MAX)
export const validateOpacity = (v: unknown) => validateRange(v, 0, 1)
export const validatePosition = (v: unknown) => validateRange(v, -POSITION_LIMIT, POSITION_LIMIT)

/** Width/height must be at least `min` mm (REQ-EDT-07). */
export function validateDimension(v: unknown, min: number): Validation {
  return validateRange(v, min, DIMENSION_MAX)
}

/** REQ-ELM-06 */
export function validateColor(v: unknown): Validation {
  return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? ok : fail('validation.color')
}

/** REQ-ELM-02 */
export function validateImageFile(file: { type: string; size: number }): Validation {
  if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) return fail('validation.imageType')
  if (file.size > IMAGE_MAX_BYTES) return fail('validation.imageSize', { max: 10 })
  if (file.size <= 0) return fail('validation.imageEmpty')
  return ok
}

/** REQ-ELM-04 */
export function validateQrData(data: unknown, ecl: QrErrorCorrection): Validation {
  if (typeof data !== 'string' || data.length === 0) return fail('validation.qrEmpty')
  if (!qrFits(data, ecl)) return fail('validation.qrTooLong')
  return ok
}

/** REQ-ELM-05 */
export function validateTableSize(rows: number, cols: number): Validation {
  if (!Number.isInteger(rows) || rows < 1 || rows > TABLE_MAX_ROWS)
    return fail('validation.tableRows', { max: TABLE_MAX_ROWS })
  if (!Number.isInteger(cols) || cols < 1 || cols > TABLE_MAX_COLS)
    return fail('validation.tableCols', { max: TABLE_MAX_COLS })
  return ok
}

/** REQ-ELM-05, REQ-MCP-03: a full table body: 1–30 rows × 1–10 columns of strings, all rows equally long. */
export function validateTableRows(rows: unknown): Validation {
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > TABLE_MAX_ROWS)
    return fail('validation.tableRows', { max: TABLE_MAX_ROWS })
  const cols = Array.isArray(rows[0]) ? rows[0].length : 0
  if (cols < 1 || cols > TABLE_MAX_COLS) return fail('validation.tableCols', { max: TABLE_MAX_COLS })
  for (const r of rows) {
    if (!Array.isArray(r) || r.length !== cols) return fail('validation.tableRagged')
    if (!r.every((c) => typeof c === 'string')) return fail('validation.tableCell')
  }
  return ok
}

/** Normalise any angle to [0, 360) (REQ-EDT-08). */
export function normalizeRotation(deg: number): number {
  if (!Number.isFinite(deg)) return 0
  const r = Math.round((((deg % 360) + 360) % 360) * 100) / 100
  return r >= 360 ? 0 : r
}
