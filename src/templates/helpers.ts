import { PLACEHOLDER_IMAGE } from '@/domain/factory'
import { round2 } from '@/domain/geometry'
import { newId } from '@/domain/ids'
import type {
  FontFamily,
  ImageElement,
  Panel,
  PamphletElement,
  QrElement,
  ShapeElement,
  Size,
  TableElement,
  TextElement,
} from '@/domain/types'

export interface Palette {
  primary: string
  secondary: string
  accent: string
  text: string
  light: string
  heading: FontFamily
  body: FontFamily
}

/** Fractional box relative to a panel. */
type F = [fx: number, fy: number, fw: number, fh: number]

const geo = (s: Size, [fx, fy, fw, fh]: F) => ({
  x: round2(s.width * fx),
  y: round2(s.height * fy),
  width: round2(s.width * fw),
  height: round2(s.height * fh),
  rotation: 0,
  locked: false,
})

/** Font size scaled to panel area, relative to an A5 panel (148.5 × 210). */
export const fs = (s: Size, base: number) => round2(base * Math.sqrt((s.width * s.height) / (148.5 * 210)))

export function text(s: Size, f: F, content: string, o: Partial<TextElement> & { size: number }): TextElement {
  const { size, ...rest } = o
  return {
    id: newId('el'),
    type: 'text',
    ...geo(s, f),
    text: content,
    fontFamily: 'sans',
    fontSize: fs(s, size),
    color: '#222222',
    bold: false,
    italic: false,
    underline: false,
    align: 'left',
    lineHeight: 1.3,
    listStyle: 'none',
    ...rest,
  }
}

export function shape(s: Size, f: F, o: Partial<ShapeElement>): ShapeElement {
  return {
    id: newId('el'),
    type: 'shape',
    ...geo(s, f),
    shape: 'rect',
    fill: '#cccccc',
    stroke: '#222222',
    strokeWidth: 0,
    cornerRadius: 0,
    opacity: 1,
    ...o,
  }
}

export function line(s: Size, fy: number, fx: number, fw: number, color: string, width = 0.5): ShapeElement {
  return shape(s, [fx, fy, fw, 0], { shape: 'line', fill: null, stroke: color, strokeWidth: width, height: 2 })
}

export function image(s: Size, f: F, o: Partial<ImageElement> = {}): ImageElement {
  return { id: newId('el'), type: 'image', ...geo(s, f), src: PLACEHOLDER_IMAGE, fit: 'cover', opacity: 1, cornerRadius: 0, ...o }
}

export function qr(s: Size, fx: number, fy: number, fw: number, data: string, color = '#000000'): QrElement {
  const side = round2(s.width * fw)
  return {
    id: newId('el'),
    type: 'qr',
    x: round2(s.width * fx),
    y: round2(s.height * fy),
    width: side,
    height: side,
    rotation: 0,
    locked: false,
    data,
    errorCorrection: 'M',
    foreground: color,
    background: '#ffffff',
  }
}

export function table(s: Size, f: F, rows: string[][], p: Palette, size = 9): TableElement {
  return {
    id: newId('el'),
    type: 'table',
    ...geo(s, f),
    rows,
    headerRow: true,
    fontFamily: p.body,
    fontSize: fs(s, size),
    color: p.text,
    borderColor: p.secondary,
    headerBackground: p.light,
  }
}

export const panel = (background: string, elements: PamphletElement[]): Panel => ({ id: newId('panel'), background, elements })

/* ---------- panel recipes ---------- */

/** A centred circle at vertical fraction fy that always fits the panel. */
function circleBox(s: Size, fy: number): F {
  const d = Math.min(0.4 * s.width, 0.2 * s.height)
  return [(1 - d / s.width) / 2, fy, d / s.width, d / s.height]
}

export type CoverStyle = 'band' | 'full' | 'frame' | 'split'

export function cover(s: Size, p: Palette, o: { kicker?: string; title: string; subtitle: string; style: CoverStyle }): Panel {
  const k = o.kicker ? [text(s, [0.1, 0.08, 0.8, 0.06], o.kicker.toUpperCase(), { size: 9, color: p.accent, bold: true, fontFamily: p.body })] : []
  switch (o.style) {
    case 'band':
      return panel('#ffffff', [
        image(s, [0, 0, 1, 0.55]),
        shape(s, [0, 0.55, 1, 0.45], { fill: p.primary }),
        text(s, [0.08, 0.6, 0.84, 0.2], o.title, { size: 26, bold: true, color: '#ffffff', fontFamily: p.heading, lineHeight: 1.1 }),
        text(s, [0.08, 0.82, 0.84, 0.12], o.subtitle, { size: 11, color: p.light, fontFamily: p.body }),
      ])
    case 'full':
      return panel(p.primary, [
        ...k,
        text(s, [0.1, 0.18, 0.8, 0.3], o.title, { size: 30, bold: true, color: '#ffffff', fontFamily: p.heading, align: 'center', lineHeight: 1.05 }),
        line(s, 0.5, 0.35, 0.3, p.accent, 1),
        text(s, [0.1, 0.54, 0.8, 0.12], o.subtitle, { size: 12, color: p.light, fontFamily: p.body, align: 'center' }),
        shape(s, circleBox(s, 0.72), { shape: 'ellipse', fill: p.accent, opacity: 0.85 }),
      ])
    case 'frame':
      return panel(p.light, [
        shape(s, [0.05, 0.035, 0.9, 0.93], { fill: null, stroke: p.primary, strokeWidth: 0.8 }),
        ...k,
        text(s, [0.12, 0.16, 0.76, 0.22], o.title, { size: 26, color: p.primary, fontFamily: p.heading, align: 'center', italic: true, lineHeight: 1.1 }),
        image(s, [0.2, 0.42, 0.6, 0.32], { cornerRadius: 2 }),
        text(s, [0.12, 0.79, 0.76, 0.1], o.subtitle, { size: 11, color: p.text, fontFamily: p.body, align: 'center' }),
      ])
    case 'split':
      return panel('#ffffff', [
        shape(s, [0, 0, 1, 0.42], { fill: p.primary }),
        ...k.map((e) => ({ ...e, color: p.light })),
        text(s, [0.08, 0.15, 0.84, 0.22], o.title, { size: 28, bold: true, color: '#ffffff', fontFamily: p.heading, lineHeight: 1.05 }),
        image(s, [0.08, 0.47, 0.84, 0.33], { cornerRadius: 3 }),
        text(s, [0.08, 0.84, 0.84, 0.1], o.subtitle, { size: 11, color: p.text, fontFamily: p.body }),
      ])
  }
}

export function article(s: Size, p: Palette, o: { heading: string; body: string; image?: boolean; bg?: string }): Panel {
  const img = o.image ?? false
  return panel(o.bg ?? '#ffffff', [
    text(s, [0.08, 0.06, 0.84, 0.1], o.heading, { size: 16, bold: true, color: p.primary, fontFamily: p.heading }),
    shape(s, [0.08, 0.155, 0.15, 0.008], { fill: p.accent }),
    ...(img ? [image(s, [0.08, 0.19, 0.84, 0.28], { cornerRadius: 2 })] : []),
    text(s, [0.08, img ? 0.5 : 0.19, 0.84, img ? 0.44 : 0.75], o.body, { size: 10, color: p.text, fontFamily: p.body, lineHeight: 1.45 }),
  ])
}

export function list(s: Size, p: Palette, o: { heading: string; items: string; numbered?: boolean; bg?: string }): Panel {
  return panel(o.bg ?? '#ffffff', [
    text(s, [0.08, 0.06, 0.84, 0.1], o.heading, { size: 16, bold: true, color: p.primary, fontFamily: p.heading }),
    shape(s, [0.08, 0.155, 0.15, 0.008], { fill: p.accent }),
    text(s, [0.08, 0.2, 0.84, 0.74], o.items, {
      size: 10.5,
      color: p.text,
      fontFamily: p.body,
      lineHeight: 1.7,
      listStyle: o.numbered ? 'numbered' : 'bullet',
    }),
  ])
}

export function tablePanel(s: Size, p: Palette, o: { heading: string; rows: string[][]; note?: string; bg?: string }): Panel {
  const h = Math.min(0.62, 0.065 * o.rows.length)
  return panel(o.bg ?? '#ffffff', [
    text(s, [0.08, 0.06, 0.84, 0.1], o.heading, { size: 16, bold: true, color: p.primary, fontFamily: p.heading }),
    shape(s, [0.08, 0.155, 0.15, 0.008], { fill: p.accent }),
    table(s, [0.08, 0.2, 0.84, h], o.rows, p),
    ...(o.note ? [text(s, [0.08, 0.24 + h, 0.84, 0.12], o.note, { size: 9, italic: true, color: p.text, fontFamily: p.body })] : []),
  ])
}

export function contact(s: Size, p: Palette, o: { heading: string; body: string; qrData: string; dark?: boolean }): Panel {
  const fg = o.dark ? '#ffffff' : p.text
  return panel(o.dark ? p.primary : p.light, [
    text(s, [0.08, 0.08, 0.84, 0.1], o.heading, { size: 16, bold: true, color: o.dark ? '#ffffff' : p.primary, fontFamily: p.heading }),
    text(s, [0.08, 0.2, 0.84, 0.36], o.body, { size: 10, color: fg, fontFamily: p.body, lineHeight: 1.5 }),
    qr(s, 0.3, 0.6, 0.4, o.qrData, o.dark ? p.primary : '#000000'),
  ])
}

export function quote(s: Size, p: Palette, o: { quote: string; by: string }): Panel {
  return panel(p.secondary, [
    text(s, [0.1, 0.12, 0.8, 0.12], '“', { size: 60, color: p.accent, fontFamily: 'serif', bold: true }),
    text(s, [0.1, 0.28, 0.8, 0.4], o.quote, { size: 15, italic: true, color: '#ffffff', fontFamily: p.heading, lineHeight: 1.35 }),
    text(s, [0.1, 0.72, 0.8, 0.08], o.by, { size: 10, color: p.light, fontFamily: p.body }),
  ])
}

/** Single-sheet flyer (flat front). */
export function flyer(s: Size, p: Palette, o: { kicker: string; title: string; body: string; details: string; qrData: string }): Panel {
  return panel('#ffffff', [
    shape(s, [0, 0, 1, 0.5], { fill: p.primary }),
    image(s, [0.55, 0.06, 0.39, 0.38], { cornerRadius: 3 }),
    text(s, [0.06, 0.07, 0.46, 0.05], o.kicker.toUpperCase(), { size: 9, bold: true, color: p.accent, fontFamily: p.body }),
    text(s, [0.06, 0.13, 0.47, 0.3], o.title, { size: 30, bold: true, color: '#ffffff', fontFamily: p.heading, lineHeight: 1.05 }),
    text(s, [0.06, 0.55, 0.88, 0.2], o.body, { size: 11, color: p.text, fontFamily: p.body, lineHeight: 1.45 }),
    shape(s, [0.06, 0.78, 0.6, 0.16], { fill: p.light, cornerRadius: 3 }),
    text(s, [0.09, 0.795, 0.54, 0.13], o.details, { size: 10, bold: true, color: p.primary, fontFamily: p.body, lineHeight: 1.5 }),
    qr(s, 0.72, 0.78, 0.22, o.qrData),
  ])
}
