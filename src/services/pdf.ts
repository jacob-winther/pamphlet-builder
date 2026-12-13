import { PDFDict, PDFDocument, PDFName, PDFString, degrees, rgb } from 'pdf-lib'
import type { OutputPage } from '@/domain/imposition'
import type { FlipEdge, FoldType, PaperSize, PrintMode } from '@/domain/types'

export const MM_TO_PT = 72 / 25.4
export const FOLD_MARK_MM = 4

export interface RasterImage {
  bytes: Uint8Array
  format: 'png' | 'jpg'
}

export interface PdfOptions {
  title: string
  mode: PrintMode
  foldType: FoldType
  paperSize: PaperSize
  flipEdge: FlipEdge
  foldMarks: boolean
}

/** Layout description stored in the PDF info dictionary (REQ-EXP-08). */
export function layoutMetadata(pages: OutputPage[], o: PdfOptions) {
  const r = (v: number) => Math.round(v * 100) / 100
  return {
    mode: o.mode,
    foldType: o.foldType,
    paperSize: o.paperSize,
    flipEdge: o.flipEdge,
    pages: pages.map((p) => ({
      side: p.side,
      sheet: p.sheet + 1,
      width: r(p.width),
      height: r(p.height),
      slots: p.slots.map((s) => ({
        panel: s.panelIndex + 1,
        x: r(s.x),
        y: r(s.y),
        width: r(s.width),
        height: r(s.height),
        rotated: s.rotated,
      })),
    })),
  }
}

/** Assemble the PDF from imposed pages and one raster image per panel (REQ-EXP-02..08). */
export async function buildPdf(pages: OutputPage[], images: Map<number, RasterImage>, o: PdfOptions): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.setTitle(o.title)
  doc.setCreator('Pamphlet Builder')
  doc.setProducer('Pamphlet Builder (pdf-lib)')
  // getInfoDict is not part of pdf-lib's public typings, but is the supported way to add custom keys.
  ;(doc as unknown as { getInfoDict(): PDFDict }).getInfoDict().set(PDFName.of('PamphletLayout'), PDFString.of(JSON.stringify(layoutMetadata(pages, o))))

  const embedded = new Map<number, Awaited<ReturnType<PDFDocument['embedPng']>>>()
  for (const [idx, img] of images) {
    embedded.set(idx, img.format === 'png' ? await doc.embedPng(img.bytes) : await doc.embedJpg(img.bytes))
  }

  for (const p of pages) {
    const W = p.width * MM_TO_PT
    const H = p.height * MM_TO_PT
    const page = doc.addPage([W, H])
    for (const s of p.slots) {
      const img = embedded.get(s.panelIndex)
      if (!img) throw new Error(`Missing image for panel ${s.panelIndex + 1}`)
      const x = s.x * MM_TO_PT
      const w = s.width * MM_TO_PT
      const h = s.height * MM_TO_PT
      const y = H - s.y * MM_TO_PT - h
      if (s.rotated) page.drawImage(img, { x: x + w, y: y + h, width: w, height: h, rotate: degrees(180) })
      else page.drawImage(img, { x, y, width: w, height: h })
    }
    if (o.foldMarks && o.mode === 'manual') {
      const len = FOLD_MARK_MM * MM_TO_PT
      for (const f of p.foldLines) {
        const fx = f * MM_TO_PT
        const style = { thickness: 0.5, color: rgb(0.35, 0.35, 0.35) }
        page.drawLine({ start: { x: fx, y: H }, end: { x: fx, y: H - len }, ...style })
        page.drawLine({ start: { x: fx, y: 0 }, end: { x: fx, y: len }, ...style })
      }
    }
  }
  return doc.save()
}
