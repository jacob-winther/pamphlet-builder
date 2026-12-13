import { describe, expect, test } from 'vitest'
import {
  IMAGE_MAX_BYTES,
  normalizeRotation,
  validateColor,
  validateCornerRadius,
  validateDimension,
  validateFontSize,
  validateImageFile,
  validateLineHeight,
  validateName,
  validateOpacity,
  validatePageCount,
  validatePosition,
  validateQrData,
  validateStrokeWidth,
  validateTableRows,
  validateTableSize,
} from '@/domain/validation'

const err = (v: { valid: boolean; error?: string }) => (v.valid ? null : v.error)

describe('REQ-LIB-03 name (ECP 2.1)', () => {
  test.each([
    ['V1 1 char', 'A'],
    ['V1 typical', 'Summer'],
    ['V1 100 chars (max)', 'x'.repeat(100)],
    ['V2 surrounding whitespace', '  Concert  '],
    ['V2 101 chars incl. whitespace trims to 100', ' ' + 'x'.repeat(100)],
    ['V3 non-ASCII', 'Kirkeblad æøå'],
  ])('%s → valid', (_, v) => expect(validateName(v).valid).toBe(true))
  test.each([
    ['I1 empty', '', 'validation.nameRequired'],
    ['I2 whitespace only', '   ', 'validation.nameRequired'],
    ['I3 101 chars', 'x'.repeat(101), 'validation.nameTooLong'],
    ['I4 null', null, 'validation.nameRequired'],
    ['I4 number', 42, 'validation.nameRequired'],
  ])('%s → %s', (_, v, e) => expect(err(validateName(v))).toBe(e))
})

describe('REQ-LIB-04 booklet page count (ECP 2.3)', () => {
  test.each([8, 12, 32, 64])('V1 %i valid', (n) => expect(validatePageCount(n).valid).toBe(true))
  test.each([
    [4, 'validation.pageCountRange'],
    [0, 'validation.pageCountRange'],
    [-8, 'validation.pageCountRange'],
    [68, 'validation.pageCountRange'],
    [100, 'validation.pageCountRange'],
    [10, 'validation.pageCountMultiple'],
    [63, 'validation.pageCountMultiple'],
    [8.5, 'validation.pageCountInteger'],
    [NaN, 'validation.pageCountInteger'],
    ['8', 'validation.pageCountInteger'],
  ])('%s → %s', (n, e) => expect(err(validatePageCount(n))).toBe(e))
})

describe('REQ-ELM-01/03/05 numeric ranges with boundaries (ECP 2.4)', () => {
  test.each([
    ['fontSize', validateFontSize, [4, 14, 200], [3.99, 0, -1, 200.01, NaN]],
    ['lineHeight', validateLineHeight, [0.8, 1.3, 3], [0.79, 3.01, NaN]],
    ['strokeWidth', validateStrokeWidth, [0, 0.5, 20], [-0.01, 20.01]],
    ['cornerRadius', validateCornerRadius, [0, 50], [-1, 50.01]],
    ['opacity', validateOpacity, [0, 0.5, 1], [-0.01, 1.01]],
    ['position', validatePosition, [-1000, 0, 1000], [-1000.01, 1000.01, Infinity]],
  ] as const)('%s', (_, fn, valid, invalid) => {
    for (const v of valid) expect(fn(v).valid, `valid ${v}`).toBe(true)
    for (const v of invalid) expect(fn(v).valid, `invalid ${v}`).toBe(false)
  })
  test('non-numbers are rejected with validation.number', () => {
    expect(err(validateFontSize('12'))).toBe('validation.number')
    expect(err(validateFontSize(undefined))).toBe('validation.number')
  })
  test('REQ-EDT-07 dimension minimum 2 mm (1 mm for line thickness)', () => {
    expect(validateDimension(2, 2).valid).toBe(true)
    expect(validateDimension(1.99, 2).valid).toBe(false)
    expect(validateDimension(1, 1).valid).toBe(true)
    expect(validateDimension(0, 1).valid).toBe(false)
    expect(validateDimension(1000, 2).valid).toBe(true)
    expect(validateDimension(1000.01, 2).valid).toBe(false)
  })
})

describe('REQ-EDT-08 rotation normalisation', () => {
  test.each([
    [0, 0],
    [45, 45],
    [359.99, 359.99],
    [360, 0],
    [-90, 270],
    [725, 5],
    [-720, 0],
    [NaN, 0],
    [Infinity, 0],
  ])('%s → %s', (inp, out) => expect(normalizeRotation(inp)).toBe(out))
})

describe('REQ-ELM-06 colour (ECP 2.5)', () => {
  test.each(['#1a2b3c', '#ABCDEF', '#000000'])('V %s', (c) => expect(validateColor(c).valid).toBe(true))
  test.each(['#abc', '1a2b3c', '#ggg000', 'red', '#1a2b3c4', '', null])('I %s', (c) =>
    expect(err(validateColor(c))).toBe('validation.color'),
  )
})

describe('REQ-ELM-02 image file (ECP 2.6)', () => {
  test.each(['image/png', 'image/jpeg', 'image/webp', 'image/gif'])('V type %s', (type) =>
    expect(validateImageFile({ type, size: 1000 }).valid).toBe(true),
  )
  test('V exactly 10 MiB', () => expect(validateImageFile({ type: 'image/png', size: IMAGE_MAX_BYTES }).valid).toBe(true))
  test('I 10 MiB + 1 byte', () =>
    expect(err(validateImageFile({ type: 'image/png', size: IMAGE_MAX_BYTES + 1 }))).toBe('validation.imageSize'))
  test.each(['text/plain', 'image/svg+xml', 'application/pdf', ''])('I type %s', (type) =>
    expect(err(validateImageFile({ type, size: 10 }))).toBe('validation.imageType'),
  )
  test('I empty file', () => expect(err(validateImageFile({ type: 'image/png', size: 0 }))).toBe('validation.imageEmpty'))
})

describe('REQ-ELM-04 QR data (ECP 2.7)', () => {
  test('V 1 char', () => expect(validateQrData('a', 'M').valid).toBe(true))
  test('V URL', () => expect(validateQrData('https://example.com', 'H').valid).toBe(true))
  test('V at capacity (2953 bytes at L)', () => expect(validateQrData('a'.repeat(2953), 'L').valid).toBe(true))
  test('I over capacity (2954 bytes at L)', () => expect(err(validateQrData('a'.repeat(2954), 'L'))).toBe('validation.qrTooLong'))
  test('I 1300 chars at H', () => expect(err(validateQrData('a'.repeat(1300), 'H'))).toBe('validation.qrTooLong'))
  test('I empty', () => expect(err(validateQrData('', 'M'))).toBe('validation.qrEmpty'))
})

describe('REQ-ELM-05 table size (ECP 2.8)', () => {
  test.each([
    [1, 1],
    [3, 2],
    [30, 10],
  ])('V %ix%i', (r, c) => expect(validateTableSize(r, c).valid).toBe(true))
  test.each([
    [0, 2, 'validation.tableRows'],
    [31, 2, 'validation.tableRows'],
    [2, 0, 'validation.tableCols'],
    [2, 11, 'validation.tableCols'],
    [1.5, 2, 'validation.tableRows'],
  ])('I %sx%s', (r, c, e) => expect(err(validateTableSize(r, c))).toBe(e))
})

describe('REQ-ELM-05 REQ-MCP-03 table rows (ECP 2.13)', () => {
  const grid = (r: number, c: number) => Array.from({ length: r }, () => Array.from({ length: c }, () => 'x'))
  test.each([
    ['V 1x1 (min)', grid(1, 1)],
    ['V 3x2', grid(3, 2)],
    ['V 30x10 (max)', grid(30, 10)],
    ['V empty strings', [['', '']]],
  ])('%s', (_, rows) => expect(validateTableRows(rows).valid).toBe(true))
  test.each([
    ['I 0 rows', [], 'validation.tableRows'],
    ['I 31 rows', grid(31, 2), 'validation.tableRows'],
    ['I 0 columns', [[]], 'validation.tableCols'],
    ['I 11 columns', grid(2, 11), 'validation.tableCols'],
    ['I ragged rows', [['a', 'b'], ['c']], 'validation.tableRagged'],
    ['I row not an array', [['a'], 'b'], 'validation.tableRagged'],
    ['I non-string cell', [['a', 1]], 'validation.tableCell'],
    ['I not an array', 'a,b', 'validation.tableRows'],
  ])('%s', (_, rows, e) => expect(err(validateTableRows(rows))).toBe(e))
})
