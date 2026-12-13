import { describe, expect, test } from 'vitest'
import { clampPosition, marginStatus, resizeBox, rotatedBounds, snapPosition, snapRotation } from '@/domain/geometry'

const panel = { width: 148.5, height: 210 }
const box = (x: number, y: number, width = 20, height = 10, rotation = 0) => ({ x, y, width, height, rotation })

describe('REQ-EDT-14 margin status (ECP 2.11)', () => {
  test('inside safe area', () => expect(marginStatus(box(10, 10), panel)).toBe('inside'))
  test('exactly on the safe margin is inside', () => expect(marginStatus(box(5, 5), panel)).toBe('inside'))
  test('crossing the 5 mm margin', () => expect(marginStatus(box(4, 10), panel)).toBe('margin'))
  test('crossing right margin', () => expect(marginStatus(box(124, 10), panel)).toBe('margin'))
  test('crossing panel edge', () => expect(marginStatus(box(-1, 10), panel)).toBe('outside'))
  test('crossing bottom edge', () => expect(marginStatus(box(10, 205), panel)).toBe('outside'))
  test('rotated element whose bounding box crosses the margin', () => {
    // Unrotated it is inside; rotated 45° its bounding box reaches y ≈ 4.15 mm.
    expect(marginStatus(box(6, 18, 40, 2, 0), panel)).toBe('inside')
    expect(marginStatus(box(6, 18, 40, 2, 45), panel)).toBe('margin')
  })
  test('rotatedBounds of 90° swaps width and height around the centre', () => {
    const b = rotatedBounds(box(0, 0, 20, 10, 90))
    expect(b.width).toBeCloseTo(10)
    expect(b.height).toBeCloseTo(20)
    expect(b.x).toBeCloseTo(5)
    expect(b.y).toBeCloseTo(-5)
  })
})

describe('REQ-EDT-14 clamping keeps ≥ min(5 mm, size) visible', () => {
  test('inside: unchanged', () => expect(clampPosition(box(10, 10), panel)).toEqual({ x: 10, y: 10 }))
  test('partly outside: allowed', () => expect(clampPosition(box(-10, -2), panel)).toEqual({ x: -10, y: -2 }))
  test('fully outside left/top: clamped to keep 5 mm', () => expect(clampPosition(box(-100, -100), panel)).toEqual({ x: -15, y: -5 }))
  test('fully outside right/bottom', () => expect(clampPosition(box(500, 500), panel)).toEqual({ x: 143.5, y: 205 }))
  test('element smaller than 5 mm stays fully visible', () =>
    expect(clampPosition(box(-50, 300, 3, 3), panel)).toEqual({ x: 0, y: 207 }))
})

describe('REQ-EDT-06 snapping (ECP 2.11)', () => {
  test('within 2 mm of panel left edge → snaps to 0', () => expect(snapPosition(box(1.5, 50), panel, null).x).toBe(0))
  test('exactly 2 mm → snaps (boundary)', () => expect(snapPosition(box(2, 50), panel, null).x).toBe(0))
  test('2.01 mm → no snap (boundary)', () => expect(snapPosition(box(7.01 + 0, 50), panel, null).x).toBe(7.01))
  test('snaps to the safe margin line', () => expect(snapPosition(box(6.5, 50), panel, null).x).toBe(5))
  test('centre snaps to panel centre', () => {
    const cx = panel.width / 2
    expect(snapPosition(box(cx - 10 + 1.2, 50), panel, null).x).toBe(cx - 10)
  })
  test('right edge snaps to panel right edge', () => expect(snapPosition(box(127.5, 50), panel, null).x).toBe(128.5))
  test('grid on, no guide nearby → rounded to 5 mm', () => expect(snapPosition(box(31.4, 52.6), panel, 5)).toEqual({ x: 30, y: 55 }))
  test('grid off, no guide nearby → free', () => expect(snapPosition(box(31.4, 52.6), panel, null)).toEqual({ x: 31.4, y: 52.6 }))
  test('guide beats grid', () => expect(snapPosition(box(6.5, 52.6), panel, 5).x).toBe(5))
})

describe('REQ-EDT-07 resize', () => {
  const opts = { keepAspect: false, minWidth: 2, minHeight: 2 }
  test('se corner grows width and height, top-left fixed', () =>
    expect(resizeBox(box(10, 10), 'se', 5, 4, opts)).toEqual({ x: 10, y: 10, width: 25, height: 14 }))
  test('nw corner keeps bottom-right fixed', () =>
    expect(resizeBox(box(10, 10), 'nw', 5, 4, opts)).toEqual({ x: 15, y: 14, width: 15, height: 6 }))
  test('e edge changes width only', () => expect(resizeBox(box(10, 10), 'e', 5, 99, opts)).toEqual({ x: 10, y: 10, width: 25, height: 10 }))
  test('n edge changes height only and keeps bottom fixed', () =>
    expect(resizeBox(box(10, 10), 'n', 99, -5, opts)).toEqual({ x: 10, y: 5, width: 20, height: 15 }))
  test('below minimum → clamped to 2 mm, opposite edge stays fixed', () =>
    expect(resizeBox(box(10, 10), 'w', 50, 0, opts)).toEqual({ x: 28, y: 10, width: 2, height: 10 }))
  test('line thickness minimum 1 mm', () =>
    expect(resizeBox(box(10, 10, 20, 2), 's', 0, -5, { ...opts, minHeight: 1 }).height).toBe(1))
  test('keepAspect on corner keeps ratio', () => {
    const r = resizeBox(box(10, 10, 20, 10), 'se', 20, 1, { ...opts, keepAspect: true })
    expect(r.width / r.height).toBeCloseTo(2)
    expect(r.width).toBe(40)
  })
  test('rotated 90°: east handle drag downwards grows width, opposite edge fixed', () => {
    const el = box(10, 10, 20, 10, 90)
    const r = resizeBox(el, 'e', 0, 6, opts)
    expect(r.width).toBeCloseTo(26)
    // centre moved down by 3 along the rotated axis
    expect(r.y + r.height / 2).toBeCloseTo(15 + 3)
    expect(r.x + r.width / 2).toBeCloseTo(20)
  })
})

describe('REQ-EDT-08 rotation snapping', () => {
  test.each([
    [7, 0],
    [8, 15],
    [44, 45],
    [-8, -15],
  ])('%s → %s', (a, b) => expect(snapRotation(a)).toBe(b))
})
