import { defineStore } from 'pinia'
import { clonePamphlet, copyName, createBlankPamphlet } from '@/domain/factory'
import { BOOKLET_DEFAULT_PAGES, isFoldType, isOrientation, isPaperSize } from '@/domain/paper'
import { parsePamphletFile, serializePamphlet } from '@/domain/schema'
import type { FoldType, Orientation, Pamphlet, PaperSize } from '@/domain/types'
import { validateName, validatePageCount, type Validation } from '@/domain/validation'
import { t } from '@/i18n'
import { downloadText, readAsText, safeFileName } from '@/services/files'
import { repository } from '@/services/repository'
import { useDialogsStore } from './dialogs'
import { useNotificationsStore } from './notifications'
import { useTemplatesStore } from './templates'

type FieldError = Extract<Validation, { valid: false }>
export type CreateResult = { ok: true; id: string } | { ok: false; errors: Record<string, FieldError> }

export interface PamphletDraft {
  name: string
  paperSize: PaperSize
  foldType: FoldType
  orientation: Orientation
  /** Kept as entered, so invalid input can be reported (REQ-LIB-04). */
  pageCount: number
  templateId: string | null
}

const defaultDraft = (): PamphletDraft => ({
  name: '',
  paperSize: 'A4',
  foldType: 'half',
  orientation: 'portrait',
  pageCount: BOOKLET_DEFAULT_PAGES,
  templateId: null,
})

export const useLibraryStore = defineStore('library', {
  state: () => ({
    pamphlets: [] as Pamphlet[],
    loaded: false,
    draft: defaultDraft(),
    /** Errors are shown only after the first submit attempt or edit of the field. */
    draftTouched: { name: false, pageCount: false },
    /** Inline rename in the library (REQ-LIB-05). */
    renaming: null as null | { id: string; name: string; error: Validation | null },
  }),
  getters: {
    /** REQ-LIB-01: newest change first. */
    sorted: (s) => [...s.pamphlets].sort((a, b) => b.updatedAt - a.updatedAt),
    byId: (s) => (id: string) => s.pamphlets.find((p) => p.id === id),
    draftNameValidation: (s): Validation => validateName(s.draft.name),
    draftPageCountValidation: (s): Validation =>
      s.draft.foldType === 'booklet' ? validatePageCount(s.draft.pageCount) : { valid: true },
    draftValid(): boolean {
      return this.draftNameValidation.valid && this.draftPageCountValidation.valid
    },
  },
  actions: {
    async load(force = false) {
      if (this.loaded && !force) return
      try {
        this.pamphlets = await repository.listPamphlets()
      } catch {
        useNotificationsStore().error('notify.loadFailed')
      }
      this.loaded = true
    },

    resetDraft(templateId: string | null = null) {
      this.draft = defaultDraft()
      this.draftTouched = { name: false, pageCount: false }
      if (templateId) this.updateDraft({ templateId })
    },

    /** REQ-TPL-04: a chosen template fixes fold type, orientation and page count. */
    updateDraft(patch: Partial<PamphletDraft>) {
      Object.assign(this.draft, patch)
      if ('name' in patch) this.draftTouched.name = true
      if ('pageCount' in patch) this.draftTouched.pageCount = true
      if (this.draft.templateId) {
        const tpl = useTemplatesStore().summaryById(this.draft.templateId)
        if (tpl) {
          this.draft.foldType = tpl.foldType
          this.draft.orientation = tpl.orientation
          this.draft.pageCount = tpl.pageCount
          if (!this.draft.name.trim() && !('name' in patch)) this.draft.name = tpl.name
        } else this.draft.templateId = null
      }
      if (this.draft.foldType !== 'flat') this.draft.orientation = 'portrait'
    },

    /** REQ-LIB-02. Returns the new pamphlet id, or null if the draft is invalid. */
    async createFromDraft(): Promise<string | null> {
      this.draftTouched = { name: true, pageCount: true }
      if (!this.draftValid) return null
      const r = await this.create(this.draft)
      return r.ok ? r.id : null
    },

    /**
     * REQ-LIB-02/03/04, REQ-TPL-04, REQ-MCP-03: validate and create a pamphlet. A template fixes
     * fold type, orientation and page count. Throws only when storage fails.
     */
    async create(d: Omit<PamphletDraft, 'templateId'> & { templateId?: string | null }): Promise<CreateResult> {
      const errors: Record<string, FieldError> = {}
      const name = validateName(d.name)
      if (!name.valid) errors.name = name
      if (!isPaperSize(d.paperSize)) errors.paperSize = { valid: false, error: 'validation.option' }
      let p: Pamphlet | null = null
      if (d.templateId) {
        if (!useTemplatesStore().summaryById(d.templateId)) errors.templateId = { valid: false, error: 'validation.unknownTemplate' }
        else if (Object.keys(errors).length === 0) p = useTemplatesStore().instantiate(d.templateId, { name: d.name.trim(), paperSize: d.paperSize })
      } else {
        if (!isFoldType(d.foldType)) errors.foldType = { valid: false, error: 'validation.option' }
        if (!isOrientation(d.orientation)) errors.orientation = { valid: false, error: 'validation.option' }
        const pages = d.foldType === 'booklet' ? validatePageCount(d.pageCount) : ({ valid: true } as Validation)
        if (!pages.valid) errors.pageCount = pages
        if (Object.keys(errors).length === 0)
          p = createBlankPamphlet({
            name: d.name.trim(),
            paperSize: d.paperSize,
            foldType: d.foldType,
            orientation: d.foldType === 'flat' ? d.orientation : 'portrait',
            pageCount: d.pageCount,
          })
      }
      if (!p) return { ok: false, errors }
      await this.save(p)
      return { ok: true, id: p.id }
    },

    /** Upsert in memory and persist (REQ-PER-01). Throws on storage failure. */
    async save(p: Pamphlet) {
      const copy = JSON.parse(JSON.stringify(p)) as Pamphlet
      const i = this.pamphlets.findIndex((x) => x.id === p.id)
      if (i >= 0) this.pamphlets[i] = copy
      else this.pamphlets.push(copy)
      await repository.savePamphlet(copy)
    },

    /** REQ-LIB-05 */
    async rename(id: string, name: string): Promise<Validation> {
      const v = validateName(name)
      const p = this.byId(id)
      if (!v.valid || !p) return v
      await this.persist({ ...p, name: name.trim(), updatedAt: Date.now() })
      return v
    },

    startRename(id: string) {
      const p = this.byId(id)
      if (p) this.renaming = { id, name: p.name, error: null }
    },
    setRenameText(name: string) {
      if (this.renaming) this.renaming = { ...this.renaming, name, error: null }
    },
    cancelRename() {
      this.renaming = null
    },
    async commitRename(): Promise<boolean> {
      if (!this.renaming) return false
      const v = await this.rename(this.renaming.id, this.renaming.name)
      if (!v.valid) {
        this.renaming = { ...this.renaming, error: v }
        return false
      }
      this.renaming = null
      return true
    },

    /** REQ-LIB-06 */
    async duplicate(id: string): Promise<string | null> {
      const p = this.byId(id)
      if (!p) return null
      const copy = clonePamphlet(p, { name: copyName(t('library.copyPrefix'), p.name) })
      await this.persist(copy)
      useNotificationsStore().success('notify.duplicated')
      return copy.id
    },

    /** REQ-LIB-07 */
    async remove(id: string): Promise<boolean> {
      const p = this.byId(id)
      if (!p) return false
      const ok = await useDialogsStore().ask({ key: 'confirm.deletePamphlet', params: { name: p.name }, danger: true })
      if (!ok) return false
      try {
        await repository.deletePamphlet(id)
      } catch {
        useNotificationsStore().error('notify.saveFailed')
        return false
      }
      this.pamphlets = this.pamphlets.filter((x) => x.id !== id)
      useNotificationsStore().success('notify.deleted')
      return true
    },

    /** REQ-LIB-08 */
    exportFile(id: string) {
      const p = this.byId(id)
      if (p) downloadText(serializePamphlet(p), `${safeFileName(p.name)}.pamphlet.json`)
    },

    /** REQ-LIB-09 */
    async importFile(file: Blob): Promise<string | null> {
      const notify = useNotificationsStore()
      let text: string
      try {
        text = await readAsText(file)
      } catch {
        notify.error('import.errors.invalidJson')
        return null
      }
      const r = parsePamphletFile(text)
      if (!r.ok) {
        notify.error(r.error)
        return null
      }
      await this.persist(r.value)
      notify.success('import.success', { name: r.value.name })
      return r.value.id
    },

    async persist(p: Pamphlet) {
      try {
        await this.save(p)
      } catch {
        useNotificationsStore().error('notify.saveFailed')
      }
    },
  },
})
