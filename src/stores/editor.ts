import { defineStore } from 'pinia'
import {
  changePaperSize,
  cloneElement,
  createElement,
  removedPagesWithContent,
  resizeBooklet,
  type NewElementKind,
} from '@/domain/factory'
import {
  GRID_MM,
  MIN_LINE_THICKNESS_MM,
  MIN_SIZE_MM,
  clampPosition,
  marginStatus,
  resizeBox,
  round2,
  snapPosition,
  snapRotation,
  type Handle,
  type MarginStatus,
} from '@/domain/geometry'
import { panelLabels, panelSize, type PanelLabel } from '@/domain/paper'
import type { Pamphlet, PamphletElement, Panel, PaperSize, Size } from '@/domain/types'
import {
  TABLE_MAX_COLS,
  TABLE_MAX_ROWS,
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
  type Validation,
} from '@/domain/validation'
import { measureImage, readAsDataUrl } from '@/services/files'
import { useDialogsStore } from './dialogs'
import { useLibraryStore } from './library'
import { useNotificationsStore } from './notifications'

export const HISTORY_LIMIT = 50
export const ZOOM_LEVELS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4] as const
export const SAVE_DELAY_MS = 400
export const DUPLICATE_OFFSET_MM = 5
export const NUDGE_MM = 1
export const NUDGE_LARGE_MM = 10

export type Zoom = number | 'fit'
export type SaveState = 'saved' | 'saving' | 'error'
export type LayerCommand = 'forward' | 'backward' | 'front' | 'back'
type FieldError = Extract<Validation, { valid: false }>
type Geometry = Pick<PamphletElement, 'x' | 'y' | 'width' | 'height' | 'rotation'>

let saveTimer: ReturnType<typeof setTimeout> | null = null

const snapshot = (p: Pamphlet) => JSON.stringify(p)
const ENUMS: Record<string, readonly string[]> = {
  fontFamily: ['sans', 'serif', 'mono', 'rounded', 'condensed', 'display'],
  align: ['left', 'center', 'right', 'justify'],
  listStyle: ['none', 'bullet', 'numbered'],
  fit: ['cover', 'contain'],
  shape: ['rect', 'ellipse', 'line'],
  errorCorrection: ['L', 'M', 'Q', 'H'],
}
const COLOR_FIELDS = ['color', 'stroke', 'foreground', 'background', 'borderColor', 'headerBackground']
const BOOL_FIELDS = ['bold', 'italic', 'underline', 'headerRow', 'locked']

export function minSize(el: PamphletElement): { minWidth: number; minHeight: number } {
  if (el.type === 'shape' && el.shape === 'line') return { minWidth: MIN_SIZE_MM, minHeight: MIN_LINE_THICKNESS_MM }
  return { minWidth: MIN_SIZE_MM, minHeight: MIN_SIZE_MM }
}

export const useEditorStore = defineStore('editor', {
  state: () => ({
    pamphlet: null as Pamphlet | null,
    activePanel: 0,
    selectedId: null as string | null,
    past: [] as string[],
    future: [] as string[],
    gesture: null as null | { snapshot: string; origin: Geometry; changed: boolean },
    /** An open transaction groups several changes into one undo step (REQ-MCP-05). */
    batch: null as null | { snapshot: string; changed: boolean },
    zoom: 'fit' as Zoom,
    showGrid: false,
    snapToGrid: false,
    showSafeArea: true,
    clipboard: null as PamphletElement | null,
    fieldErrors: {} as Record<string, FieldError>,
    saveState: 'saved' as SaveState,
  }),

  getters: {
    panels: (s): Panel[] => s.pamphlet?.panels ?? [],
    panel(): Panel | null {
      return this.panels[this.activePanel] ?? null
    },
    panelSizes: (s): Size[] => {
      const p = s.pamphlet
      if (!p) return []
      return p.panels.map((_, i) => panelSize(p.paperSize, p.foldType, p.orientation, i))
    },
    panelSize(): Size {
      return this.panelSizes[this.activePanel] ?? { width: 1, height: 1 }
    },
    labels: (s): PanelLabel[] => (s.pamphlet ? panelLabels(s.pamphlet.foldType, s.pamphlet.panels.length) : []),
    selected(): PamphletElement | null {
      return this.panel?.elements.find((e) => e.id === this.selectedId) ?? null
    },
    selectedStatus(): MarginStatus | null {
      return this.selected ? marginStatus(this.selected, this.panelSize) : null
    },
    canUndo: (s) => s.past.length > 0,
    canRedo: (s) => s.future.length > 0,
    isBooklet: (s) => s.pamphlet?.foldType === 'booklet',
  },

  actions: {
    /* ------------------------- lifecycle ------------------------- */
    async open(id: string): Promise<boolean> {
      await this.flushSave()
      const library = useLibraryStore()
      await library.load()
      const p = library.byId(id)
      if (!p) return false
      this.pamphlet = JSON.parse(JSON.stringify(p)) as Pamphlet
      this.activePanel = 0
      this.selectedId = null
      this.past = []
      this.future = []
      this.gesture = null
      this.batch = null
      this.fieldErrors = {}
      this.saveState = 'saved'
      return true
    },

    async close() {
      await this.flushSave()
      this.pamphlet = null
      this.selectedId = null
    },

    /* ------------------------- history & saving ------------------------- */
    /** Apply a document change as one undoable step (REQ-EDT-12) and schedule auto-save. */
    change(fn: (p: Pamphlet) => void) {
      if (!this.pamphlet) return
      if (this.gesture) this.gesture.changed = true
      else if (this.batch) this.batch.changed = true
      else this.pushHistory(snapshot(this.pamphlet))
      fn(this.pamphlet)
      this.pamphlet.updatedAt = Date.now()
      this.scheduleSave()
    },

    pushHistory(snap: string) {
      this.past.push(snap)
      if (this.past.length > HISTORY_LIMIT) this.past.shift()
      this.future = []
    },

    /**
     * REQ-MCP-05: run `fn` as one undo step. When `succeeded(result)` is false, or `fn` throws,
     * every change it made is rolled back and no step is recorded.
     */
    transaction<T>(fn: () => T, succeeded: (result: T) => boolean = Boolean): T {
      if (!this.pamphlet || this.gesture || this.batch) return fn()
      const b = { snapshot: snapshot(this.pamphlet), changed: false }
      this.batch = b
      let result: T
      try {
        result = fn()
      } catch (err) {
        this.batch = null
        if (b.changed) this.restore(b.snapshot)
        throw err
      }
      this.batch = null
      if (!succeeded(result)) {
        if (b.changed) this.restore(b.snapshot)
      } else if (b.changed) this.pushHistory(b.snapshot)
      return result
    },

    restore(json: string) {
      this.pamphlet = JSON.parse(json) as Pamphlet
      if (this.activePanel >= this.pamphlet.panels.length) this.activePanel = this.pamphlet.panels.length - 1
      if (!this.selected) this.selectedId = null
      this.fieldErrors = {}
      this.scheduleSave()
    },

    undo() {
      if (!this.pamphlet || this.past.length === 0) return
      this.future.push(snapshot(this.pamphlet))
      this.restore(this.past.pop()!)
    },

    redo() {
      if (!this.pamphlet || this.future.length === 0) return
      this.past.push(snapshot(this.pamphlet))
      this.restore(this.future.pop()!)
    },

    /** REQ-PER-01: debounced auto-save. */
    scheduleSave() {
      this.saveState = 'saving'
      if (saveTimer) clearTimeout(saveTimer)
      saveTimer = setTimeout(() => void this.flushSave(), SAVE_DELAY_MS)
    },

    async flushSave() {
      if (saveTimer) {
        clearTimeout(saveTimer)
        saveTimer = null
      } else if (this.saveState !== 'saving') return
      if (!this.pamphlet) return
      try {
        await useLibraryStore().save(this.pamphlet)
        this.saveState = 'saved'
      } catch {
        // REQ-PER-03: keep the in-memory document, tell the user.
        this.saveState = 'error'
        useNotificationsStore().error('notify.saveFailed')
      }
    },

    /* ------------------------- selection & view ------------------------- */
    selectPanel(i: number) {
      if (i < 0 || i >= this.panels.length) return
      this.activePanel = i
      this.select(null)
    },
    select(id: string | null) {
      this.selectedId = id
      this.fieldErrors = {}
    },
    setZoom(z: Zoom) {
      this.zoom = z === 'fit' ? 'fit' : (ZOOM_LEVELS as readonly number[]).includes(z) ? z : this.zoom
    },
    zoomStep(dir: 1 | -1, current: number) {
      const levels = ZOOM_LEVELS as readonly number[]
      const next = dir > 0 ? levels.find((l) => l > current + 1e-6) : [...levels].reverse().find((l) => l < current - 1e-6)
      if (next) this.zoom = next
    },
    toggle(flag: 'showGrid' | 'snapToGrid' | 'showSafeArea') {
      this[flag] = !this[flag]
    },

    /* ------------------------- element CRUD ------------------------- */
    findElement(id: string): PamphletElement | undefined {
      return this.panel?.elements.find((e) => e.id === id)
    },

    /** Index of the panel holding element `id`, or -1. */
    panelOf(id: string): number {
      return this.panels.findIndex((p) => p.elements.some((e) => e.id === id))
    },

    /** REQ-EDT-04 */
    addElement(kind: NewElementKind): string | null {
      if (!this.panel) return null
      const el = createElement(kind, this.panelSize)
      const idx = this.activePanel
      this.change((p) => p.panels[idx].elements.push(el))
      this.select(el.id)
      return el.id
    },

    /** REQ-ELM-02: add an uploaded image, sized to its aspect ratio. */
    async addImage(file: File): Promise<string | null> {
      const src = await this.readImage(file)
      if (!src || !this.panel) return null
      const id = this.addElement('image')
      if (!id) return null
      const dims = await measureImage(src)
      const ps = this.panelSize
      const width = round2(Math.min(ps.width * 0.6, 80))
      const height = round2(Math.min(ps.height * 0.8, (width * dims.height) / dims.width))
      const w2 = round2((height * dims.width) / dims.height)
      this.mutateLast(id, (e) => {
        if (e.type !== 'image') return
        e.src = src
        e.width = Math.max(MIN_SIZE_MM, w2)
        e.height = Math.max(MIN_SIZE_MM, height)
        e.x = round2((ps.width - e.width) / 2)
        e.y = round2((ps.height - e.height) / 2)
      })
      return id
    },

    async replaceImage(id: string, file: File): Promise<boolean> {
      const el = this.findElement(id)
      if (!el || el.type !== 'image' || el.locked) return false
      const src = await this.readImage(file)
      if (!src) return false
      this.change(() => {
        el.src = src
      })
      return true
    },

    async readImage(file: File): Promise<string | null> {
      const v = validateImageFile(file)
      if (!v.valid) {
        useNotificationsStore().error(v.error, v.params)
        return null
      }
      try {
        return await readAsDataUrl(file)
      } catch {
        useNotificationsStore().error('validation.imageType')
        return null
      }
    },

    /** Modify an element as part of the most recent history step (no new step). */
    mutateLast(id: string, fn: (e: PamphletElement) => void) {
      const el = this.findElement(id)
      if (!el || !this.pamphlet) return
      fn(el)
      this.scheduleSave()
    },

    /**
     * REQ-EDT-13: validated property update. Invalid fields are reported in fieldErrors and
     * the document is left unchanged. Locked elements accept only the `locked` field (REQ-EDT-11).
     */
    updateElement(id: string, patch: Record<string, unknown>): boolean {
      const el = this.findElement(id)
      if (!el) return false
      const errors: Record<string, FieldError> = {}
      const apply: Record<string, unknown> = {}
      const { minWidth, minHeight } = minSize(el)
      const fail = (field: string, v: Validation) => {
        if (!v.valid) errors[field] = v
        return !v.valid
      }

      for (const [field, value] of Object.entries(patch)) {
        if (el.locked && field !== 'locked') {
          errors[field] = { valid: false, error: 'validation.locked' }
          continue
        }
        if (field === 'x' || field === 'y') {
          if (!fail(field, validatePosition(value))) apply[field] = value
        } else if (field === 'width' || field === 'height') {
          if (!fail(field, validateDimension(value, field === 'width' ? minWidth : minHeight))) {
            apply[field] = value
            if (el.type === 'qr') apply[field === 'width' ? 'height' : 'width'] = value
          }
        } else if (field === 'rotation') {
          if (typeof value !== 'number' || !Number.isFinite(value)) errors[field] = { valid: false, error: 'validation.number' }
          else apply[field] = normalizeRotation(value)
        } else if (field === 'fontSize') {
          if (!fail(field, validateFontSize(value))) apply[field] = value
        } else if (field === 'lineHeight') {
          if (!fail(field, validateLineHeight(value))) apply[field] = value
        } else if (field === 'strokeWidth') {
          if (!fail(field, validateStrokeWidth(value))) apply[field] = value
        } else if (field === 'cornerRadius') {
          if (!fail(field, validateCornerRadius(value))) apply[field] = value
        } else if (field === 'opacity') {
          if (!fail(field, validateOpacity(value))) apply[field] = value
        } else if (COLOR_FIELDS.includes(field)) {
          if (!fail(field, validateColor(value))) apply[field] = value
        } else if (field === 'fill') {
          if (value === null || !fail(field, validateColor(value))) apply[field] = value
        } else if (BOOL_FIELDS.includes(field)) {
          apply[field] = Boolean(value)
        } else if (field in ENUMS) {
          if (typeof value === 'string' && ENUMS[field].includes(value)) apply[field] = value
          else errors[field] = { valid: false, error: 'validation.option' }
        } else if (field === 'text') {
          apply[field] = typeof value === 'string' ? value : String(value ?? '')
        } else if (field === 'rows' && el.type === 'table') {
          if (!fail(field, validateTableRows(value))) apply[field] = (value as string[][]).map((r) => [...r])
        } else if (field === 'data' && el.type === 'qr') {
          const ecl = (patch.errorCorrection as typeof el.errorCorrection) ?? el.errorCorrection
          if (!fail(field, validateQrData(value, ecl))) apply[field] = value
        } else {
          errors[field] = { valid: false, error: 'validation.unknownField' }
        }
      }
      // Changing error correction must keep the existing data valid.
      if (el.type === 'qr' && 'errorCorrection' in apply && !('data' in patch)) {
        if (fail('data', validateQrData(el.data, apply.errorCorrection as typeof el.errorCorrection)))
          delete apply.errorCorrection
      }

      const fieldsInPatch = Object.keys(patch)
      for (const f of fieldsInPatch) delete this.fieldErrors[f]
      Object.assign(this.fieldErrors, errors)
      if (Object.keys(errors).length > 0 || Object.keys(apply).length === 0) return false

      this.change(() => {
        Object.assign(el, apply)
        if ('x' in apply || 'y' in apply || 'width' in apply || 'height' in apply) {
          Object.assign(el, clampPosition(el, this.panelSize))
        }
      })
      return true
    },

    /* ------------------------- gestures (REQ-EDT-06..08) ------------------------- */
    beginGesture(id: string): boolean {
      const el = this.findElement(id)
      if (!el || !this.pamphlet || el.locked) return false
      this.select(id)
      this.gesture = {
        snapshot: snapshot(this.pamphlet),
        origin: { x: el.x, y: el.y, width: el.width, height: el.height, rotation: el.rotation },
        changed: false,
      }
      return true
    },

    endGesture() {
      const g = this.gesture
      this.gesture = null
      if (g?.changed) this.pushHistory(g.snapshot)
    },

    /** Move by a cumulative delta since the gesture began, with snapping and clamping. */
    dragTo(id: string, dx: number, dy: number) {
      const el = this.findElement(id)
      const g = this.gesture
      if (!el || !g) return
      const proposed = { x: g.origin.x + dx, y: g.origin.y + dy, width: el.width, height: el.height }
      const snapped = snapPosition(proposed, this.panelSize, this.snapToGrid ? GRID_MM : null)
      const pos = clampPosition({ ...proposed, ...snapped }, this.panelSize)
      if (pos.x === el.x && pos.y === el.y) return
      this.change(() => Object.assign(el, pos))
    },

    resizeTo(id: string, handle: Handle, dx: number, dy: number, keepAspect: boolean) {
      const el = this.findElement(id)
      const g = this.gesture
      if (!el || !g) return
      const box = resizeBox(g.origin, handle, dx, dy, {
        keepAspect: keepAspect || el.type === 'qr',
        ...minSize(el),
      })
      if (el.type === 'qr') box.height = box.width
      const pos = clampPosition(box, this.panelSize)
      this.change(() => Object.assign(el, { ...box, ...pos }))
    },

    rotateTo(id: string, angle: number, snap: boolean) {
      const el = this.findElement(id)
      if (!el || !this.gesture) return
      const r = normalizeRotation(snap ? snapRotation(angle) : Math.round(angle))
      if (r !== el.rotation) this.change(() => (el.rotation = r))
    },

    /** Arrow keys (REQ-EDT-06): one undo step per press, no snapping. */
    nudge(dx: number, dy: number) {
      const el = this.selected
      if (!el || el.locked) return
      const pos = clampPosition({ x: round2(el.x + dx), y: round2(el.y + dy), width: el.width, height: el.height }, this.panelSize)
      this.change(() => Object.assign(el, pos))
    },

    /* ------------------------- commands ------------------------- */
    deleteSelected(): boolean {
      const el = this.selected
      if (!el || el.locked) return false
      const idx = this.activePanel
      this.change((p) => {
        p.panels[idx].elements = p.panels[idx].elements.filter((e) => e.id !== el.id)
      })
      this.select(null)
      return true
    },

    /** REQ-EDT-10 */
    duplicateSelected(): string | null {
      const el = this.selected
      if (!el) return null
      const copy = cloneElement(el, DUPLICATE_OFFSET_MM)
      copy.locked = false
      Object.assign(copy, clampPosition(copy, this.panelSize))
      const idx = this.activePanel
      this.change((p) => p.panels[idx].elements.push(copy))
      this.select(copy.id)
      return copy.id
    },

    /** REQ-EDT-10. Returns whether an element was copied. */
    copySelected(): boolean {
      if (!this.selected) return false
      this.clipboard = JSON.parse(JSON.stringify(this.selected)) as PamphletElement
      return true
    },

    /**
     * REQ-ELM-07, REQ-EDT-10: Ctrl/Cmd + V. An image on the system clipboard wins; otherwise the element
     * copied in the editor is pasted. Returns whether anything was pasted.
     */
    async pasteFromClipboard(files: File[]): Promise<boolean> {
      if (!this.pamphlet) return false
      const image = files.find((f) => f.type.startsWith('image/'))
      if (image) return (await this.addImage(image)) !== null
      return this.paste() !== null
    },

    paste(): string | null {
      if (!this.clipboard || !this.panel) return null
      const sameSpot = this.panel.elements.some((e) => e.x === this.clipboard!.x && e.y === this.clipboard!.y)
      const copy = cloneElement(this.clipboard, sameSpot ? DUPLICATE_OFFSET_MM : 0)
      copy.locked = false
      Object.assign(copy, clampPosition(copy, this.panelSize))
      const idx = this.activePanel
      this.change((p) => p.panels[idx].elements.push(copy))
      this.select(copy.id)
      return copy.id
    },

    /** REQ-EDT-09 */
    layer(cmd: LayerCommand) {
      const el = this.selected
      const panel = this.panel
      if (!el || !panel) return
      const list = panel.elements
      const i = list.indexOf(el)
      const target = cmd === 'front' ? list.length - 1 : cmd === 'back' ? 0 : cmd === 'forward' ? i + 1 : i - 1
      if (target < 0 || target >= list.length || target === i) return
      this.change(() => {
        list.splice(i, 1)
        list.splice(target, 0, el)
      })
    },

    /** REQ-EDT-15 */
    setPanelBackground(color: string): boolean {
      const v = validateColor(color)
      delete this.fieldErrors.panelBackground
      if (!v.valid) {
        this.fieldErrors.panelBackground = v
        return false
      }
      const idx = this.activePanel
      this.change((p) => (p.panels[idx].background = color))
      return true
    },

    /* ------------------------- tables (REQ-ELM-05) ------------------------- */
    tableEdit(id: string, op: 'addRow' | 'removeRow' | 'addCol' | 'removeCol'): boolean {
      const el = this.findElement(id)
      if (!el || el.type !== 'table' || el.locked) return false
      const rows = el.rows.length
      const cols = el.rows[0]?.length ?? 0
      const allowed =
        (op === 'addRow' && rows < TABLE_MAX_ROWS) ||
        (op === 'removeRow' && rows > 1) ||
        (op === 'addCol' && cols < TABLE_MAX_COLS) ||
        (op === 'removeCol' && cols > 1)
      if (!allowed) return false
      this.change(() => {
        if (op === 'addRow') el.rows.push(Array.from({ length: cols }, () => ''))
        if (op === 'removeRow') el.rows.pop()
        if (op === 'addCol') el.rows.forEach((r) => r.push(''))
        if (op === 'removeCol') el.rows.forEach((r) => r.pop())
      })
      return true
    },

    setCell(id: string, row: number, col: number, value: string) {
      const el = this.findElement(id)
      if (!el || el.type !== 'table' || el.locked || el.rows[row]?.[col] === undefined) return
      if (el.rows[row][col] === value) return
      this.change(() => (el.rows[row][col] = value))
    },

    /* ------------------------- document-level ------------------------- */
    rename(name: string): boolean {
      const v = validateName(name)
      delete this.fieldErrors.name
      if (!v.valid) {
        this.fieldErrors.name = v
        return false
      }
      this.change((p) => (p.name = name.trim()))
      return true
    },

    /** REQ-FMT-04 */
    changePaperSize(paper: PaperSize) {
      if (!this.pamphlet || this.pamphlet.paperSize === paper) return
      this.change((p) => {
        const next = changePaperSize(p, paper)
        p.paperSize = next.paperSize
        p.panels = next.panels
      })
    },

    /** REQ-FMT-05 */
    async setPageCount(n: number): Promise<boolean> {
      const p = this.pamphlet
      delete this.fieldErrors.pageCount
      if (!p || p.foldType !== 'booklet') return false
      const v = validatePageCount(n)
      if (!v.valid) {
        this.fieldErrors.pageCount = v
        return false
      }
      if (n === p.panels.length) return true
      if (!(await this.confirmPageCount(n))) return false
      this.applyPageCount(n)
      return true
    },

    /** Ask before removing pages with content (REQ-FMT-05). True when nothing is lost or the user agrees. */
    async confirmPageCount(n: number): Promise<boolean> {
      const lost = this.pamphlet ? removedPagesWithContent(this.pamphlet.panels, n) : []
      if (lost.length === 0) return true
      return useDialogsStore().ask({ key: 'confirm.removePages', params: { count: lost.length }, danger: true })
    },

    /** Resize a booklet to a valid page count, without asking. */
    applyPageCount(n: number) {
      if (!this.pamphlet || this.pamphlet.panels.length === n) return
      this.change((doc) => (doc.panels = resizeBooklet(doc.panels, n)))
      if (this.activePanel >= n) this.activePanel = n - 1
      this.select(null)
    },

    /* ------------------------- keyboard (REQ-EDT-05/06/10/12/16) ------------------------- */
    handleShortcut(e: { key: string; ctrl: boolean; shift: boolean; inInput: boolean }): boolean {
      if (e.inInput || !this.pamphlet) return false
      const k = e.key.toLowerCase()
      if (e.ctrl) {
        if (k === 'z' && !e.shift) return this.undo(), true
        if ((k === 'z' && e.shift) || k === 'y') return this.redo(), true
        if (k === 'd') return this.duplicateSelected(), true
        // Ctrl/Cmd + C / V are handled through the browser's copy and paste events (REQ-ELM-07).
        return false
      }
      const step = e.shift ? NUDGE_LARGE_MM : NUDGE_MM
      switch (e.key) {
        case 'Escape':
          this.select(null)
          return true
        case 'Delete':
        case 'Backspace':
          return this.deleteSelected()
        case 'ArrowLeft':
          return this.selected ? (this.nudge(-step, 0), true) : false
        case 'ArrowRight':
          return this.selected ? (this.nudge(step, 0), true) : false
        case 'ArrowUp':
          return this.selected ? (this.nudge(0, -step), true) : false
        case 'ArrowDown':
          return this.selected ? (this.nudge(0, step), true) : false
      }
      return false
    },
  },
})
