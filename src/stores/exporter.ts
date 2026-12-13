import { defineStore } from 'pinia'
import { backSideRotated, finisherUsesReadingOrder, impose, naturalFlipEdge, type OutputPage } from '@/domain/imposition'
import { panelSize } from '@/domain/paper'
import type { FlipEdge, PrintMode } from '@/domain/types'
import { downloadBlob, safeFileName } from '@/services/files'
import { buildPdf, type RasterImage } from '@/services/pdf'
import { rasterizePanel, type Rasterizer } from '@/services/rasterizer'
import { useEditorStore } from './editor'
import { useNotificationsStore } from './notifications'

export const DPI_OPTIONS = [150, 300] as const
export type Dpi = (typeof DPI_OPTIONS)[number]

export interface Instruction {
  key: string
  params?: Record<string, string | number>
}

let rasterizer: Rasterizer = rasterizePanel
/** Test seam: replace the DOM rasterizer. */
export function setRasterizer(fn: Rasterizer) {
  rasterizer = fn
}

export const useExporterStore = defineStore('exporter', {
  state: () => ({
    open: false,
    mode: 'manual' as PrintMode,
    flipEdge: 'short' as FlipEdge,
    foldMarks: true,
    dpi: 300 as Dpi,
    running: false,
    progress: { done: 0, total: 0 },
  }),
  getters: {
    pages(s): OutputPage[] {
      const p = useEditorStore().pamphlet
      if (!p) return []
      return impose({
        paperSize: p.paperSize,
        foldType: p.foldType,
        orientation: p.orientation,
        pageCount: p.panels.length,
        mode: s.mode,
        flipEdge: s.flipEdge,
      })
    },
    /** Booklet printer mode outputs reading-order pages (REQ-EXP-03). */
    readingOrder(s): boolean {
      const p = useEditorStore().pamphlet
      return !!p && s.mode === 'finisher' && finisherUsesReadingOrder(p.foldType)
    },
    hasFolds(): boolean {
      return useEditorStore().pamphlet?.foldType !== 'flat'
    },
    backsRotated(s): boolean {
      const p = useEditorStore().pamphlet
      return !!p && !this.readingOrder && backSideRotated(p.foldType, p.orientation, s.flipEdge)
    },
    /** REQ-EXP-07: printing instructions for the current mode and fold type. */
    instructions(s): Instruction[] {
      const p = useEditorStore().pamphlet
      if (!p) return []
      const paper = p.paperSize
      const foldKey = { flat: 'flat', half: 'half', 'trifold-letter': 'trifoldLetter', 'trifold-z': 'trifoldZ', booklet: 'booklet', 'two-up': 'twoUp' }[p.foldType]
      const sheets = p.foldType === 'booklet' ? p.panels.length / 4 : 1
      if (this.readingOrder) {
        const ps = panelSize(p.paperSize, p.foldType, p.orientation, 0)
        return [
          { key: 'instructions.finisher.pages', params: { count: p.panels.length, w: Math.round(ps.width * 10) / 10, h: ps.height } },
          { key: 'instructions.finisher.booklet', params: { paper } },
          { key: 'instructions.finisher.fold' },
          { key: 'instructions.common.actualSize' },
        ]
      }
      const list: Instruction[] = [
        { key: 'instructions.common.paper', params: { paper, sheets } },
        { key: 'instructions.common.duplex' },
        { key: s.flipEdge === 'short' ? 'instructions.common.flipShort' : 'instructions.common.flipLong' },
        { key: 'instructions.common.actualSize' },
      ]
      if (s.mode === 'finisher' && p.foldType !== 'flat') list.push({ key: `instructions.finisherFold.${foldKey}` })
      list.push({ key: `instructions.fold.${foldKey}` })
      if (p.foldType === 'two-up') list.push({ key: 'instructions.common.twoUpCopies' })
      return list
    },
  },
  actions: {
    openDialog() {
      const p = useEditorStore().pamphlet
      if (!p) return
      this.flipEdge = naturalFlipEdge(p.foldType, p.orientation)
      this.progress = { done: 0, total: 0 }
      this.open = true
    },
    closeDialog() {
      if (!this.running) this.open = false
    },
    setOptions(o: Partial<{ mode: PrintMode; flipEdge: FlipEdge; foldMarks: boolean; dpi: Dpi }>) {
      if (o.mode === 'manual' || o.mode === 'finisher') this.mode = o.mode
      if (o.flipEdge === 'short' || o.flipEdge === 'long') this.flipEdge = o.flipEdge
      if (typeof o.foldMarks === 'boolean') this.foldMarks = o.foldMarks
      if (o.dpi && (DPI_OPTIONS as readonly number[]).includes(o.dpi)) this.dpi = o.dpi
    },
    /** REQ-EXP-01..10 */
    async exportPdf(): Promise<boolean> {
      const editor = useEditorStore()
      const p = editor.pamphlet
      if (!p || this.running) return false
      this.running = true
      const pages = this.pages
      const used = [...new Set(pages.flatMap((pg) => pg.slots.map((s) => s.panelIndex)))].sort((a, b) => a - b)
      this.progress = { done: 0, total: used.length }
      try {
        await editor.flushSave()
        const images = new Map<number, RasterImage>()
        for (const i of used) {
          images.set(i, await rasterizer(p.panels[i], editor.panelSizes[i], this.dpi))
          this.progress.done += 1
        }
        const bytes = await buildPdf(pages, images, {
          title: p.name,
          mode: this.mode,
          foldType: p.foldType,
          paperSize: p.paperSize,
          flipEdge: this.flipEdge,
          foldMarks: this.foldMarks && this.hasFolds,
        })
        downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `${safeFileName(p.name)}.pdf`)
        useNotificationsStore().success('notify.exported')
        this.running = false
        this.open = false
        return true
      } catch (err) {
        console.error(err)
        useNotificationsStore().error('notify.exportFailed')
        this.running = false
        return false
      }
    },
  },
})
