import { SAFE_MARGIN_MM } from './paper'
import type { BaseElement, Size } from './types'

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export const SNAP_THRESHOLD_MM = 2
export const GRID_MM = 5
export const MIN_SIZE_MM = 2
export const MIN_LINE_THICKNESS_MM = 1
export const MIN_VISIBLE_MM = 5

export const round2 = (v: number) => Math.round(v * 100) / 100

/** Axis-aligned bounding box of a rotated element. */
export function rotatedBounds(el: Pick<BaseElement, 'x' | 'y' | 'width' | 'height' | 'rotation'>): Box {
  const rad = (el.rotation * Math.PI) / 180
  const cos = Math.abs(Math.cos(rad))
  const sin = Math.abs(Math.sin(rad))
  const w = el.width * cos + el.height * sin
  const h = el.width * sin + el.height * cos
  const cx = el.x + el.width / 2
  const cy = el.y + el.height / 2
  return { x: cx - w / 2, y: cy - h / 2, width: w, height: h }
}

export type MarginStatus = 'inside' | 'margin' | 'outside'

/** REQ-EDT-14: inside the safe area, crossing the safe margin, or crossing the panel edge. */
export function marginStatus(el: Pick<BaseElement, 'x' | 'y' | 'width' | 'height' | 'rotation'>, panel: Size): MarginStatus {
  const b = rotatedBounds(el)
  const eps = 0.01
  if (b.x < -eps || b.y < -eps || b.x + b.width > panel.width + eps || b.y + b.height > panel.height + eps)
    return 'outside'
  const m = SAFE_MARGIN_MM
  if (b.x < m - eps || b.y < m - eps || b.x + b.width > panel.width - m + eps || b.y + b.height > panel.height - m + eps)
    return 'margin'
  return 'inside'
}

/** Clamp so at least min(5 mm, size) of the element stays within the panel (REQ-EDT-14). */
export function clampPosition(box: Box, panel: Size): { x: number; y: number } {
  const vx = Math.min(MIN_VISIBLE_MM, box.width)
  const vy = Math.min(MIN_VISIBLE_MM, box.height)
  return {
    x: round2(Math.min(Math.max(box.x, vx - box.width), panel.width - vx)),
    y: round2(Math.min(Math.max(box.y, vy - box.height), panel.height - vy)),
  }
}

function snapAxis(start: number, size: number, panelLen: number, grid: number | null): number {
  const targets = [0, SAFE_MARGIN_MM, panelLen / 2, panelLen - SAFE_MARGIN_MM, panelLen]
  const anchors = [0, size / 2, size] // element start, centre, end
  let best: { d: number; value: number } | null = null
  for (const a of anchors) {
    for (const t of targets) {
      const d = Math.abs(start + a - t)
      if (d <= SNAP_THRESHOLD_MM && (!best || d < best.d)) best = { d, value: t - a }
    }
  }
  if (best) return best.value
  if (grid) return Math.round(start / grid) * grid
  return start
}

/** REQ-EDT-06: snap a proposed position to panel guides, then optionally to the grid. */
export function snapPosition(box: Box, panel: Size, grid: number | null): { x: number; y: number } {
  return {
    x: round2(snapAxis(box.x, box.width, panel.width, grid)),
    y: round2(snapAxis(box.y, box.height, panel.height, grid)),
  }
}

export type Handle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

export interface ResizeOptions {
  keepAspect: boolean
  minWidth: number
  minHeight: number
}

function rotate(x: number, y: number, deg: number) {
  const r = (deg * Math.PI) / 180
  return { x: x * Math.cos(r) - y * Math.sin(r), y: x * Math.sin(r) + y * Math.cos(r) }
}

/**
 * REQ-EDT-07: resize from a handle by a pointer delta (mm, panel coordinates), keeping the
 * opposite edge/corner fixed, also for rotated elements.
 */
export function resizeBox(
  el: Box & { rotation: number },
  handle: Handle,
  dx: number,
  dy: number,
  opts: ResizeOptions,
): Box {
  const hx = handle.includes('e') ? 1 : handle.includes('w') ? -1 : 0
  const hy = handle.includes('s') ? 1 : handle.includes('n') ? -1 : 0
  const local = rotate(dx, dy, -el.rotation)
  let w = el.width + hx * local.x
  let h = el.height + hy * local.y
  if (opts.keepAspect && el.width > 0 && el.height > 0) {
    const ratio = el.width / el.height
    if (hx !== 0 && hy !== 0) {
      const sw = w / el.width
      const sh = h / el.height
      const s = Math.abs(sw - 1) > Math.abs(sh - 1) ? sw : sh
      w = el.width * s
      h = el.height * s
    } else if (hx !== 0) h = w / ratio
    else w = h * ratio
    // enforce minimums while keeping the ratio
    const minScale = Math.max(opts.minWidth / el.width, opts.minHeight / el.height)
    if (w / el.width < minScale) {
      w = el.width * minScale
      h = el.height * minScale
    }
  }
  w = Math.max(opts.minWidth, w)
  h = Math.max(opts.minHeight, h)
  const dw = w - el.width
  const dh = h - el.height
  // For edge handles with keepAspect, grow symmetrically on the free axis.
  const sx = hx !== 0 ? hx : 0
  const sy = hy !== 0 ? hy : 0
  const shift = rotate((sx * dw) / 2, (sy * dh) / 2, el.rotation)
  const cx = el.x + el.width / 2 + shift.x
  const cy = el.y + el.height / 2 + shift.y
  return { x: round2(cx - w / 2), y: round2(cy - h / 2), width: round2(w), height: round2(h) }
}

/** Snap rotation to 15° steps (REQ-EDT-08, Shift). */
export function snapRotation(deg: number, step = 15): number {
  return Math.round(deg / step) * step
}
