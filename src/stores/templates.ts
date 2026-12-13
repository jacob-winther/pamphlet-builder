import { defineStore } from 'pinia'
import { parseTemplateFile, serializeTemplate } from '@/domain/schema'
import { panelSize } from '@/domain/paper'
import type { CustomTemplate, FoldType, Pamphlet, Panel, PaperSize, Size, TemplateCategory, TemplateSummary } from '@/domain/types'
import { validateName, type Validation } from '@/domain/validation'
import { downloadText, readAsText, safeFileName } from '@/services/files'
import { repository } from '@/services/repository'
import {
  BUILT_IN_TEMPLATES,
  builtInSummary,
  customSummary,
  findBuiltIn,
  instantiateBuiltIn,
  instantiateCustom,
  templateFromPamphlet,
} from '@/templates'
import { useDialogsStore } from './dialogs'
import { useNotificationsStore } from './notifications'
import { useSettingsStore } from './settings'

export type CategoryFilter = 'all' | TemplateCategory
export type FoldFilter = 'all' | FoldType

export const TEMPLATE_CATEGORIES: TemplateCategory[] = ['business', 'events', 'restaurant', 'community', 'church', 'custom']

export const useTemplatesStore = defineStore('templates', {
  state: () => ({
    custom: [] as CustomTemplate[],
    loaded: false,
    categoryFilter: 'all' as CategoryFilter,
    foldFilter: 'all' as FoldFilter,
    saveDialog: null as null | { name: string; error: Validation | null },
  }),
  getters: {
    /** REQ-TPL-03: built-in (in the UI language) followed by custom templates. */
    all(s): TemplateSummary[] {
      const locale = useSettingsStore().locale
      return [...BUILT_IN_TEMPLATES.map((t) => builtInSummary(t, locale)), ...s.custom.map(customSummary)]
    },
    filtered(s): TemplateSummary[] {
      return this.all.filter(
        (t) => (s.categoryFilter === 'all' || t.category === s.categoryFilter) && (s.foldFilter === 'all' || t.foldType === s.foldFilter),
      )
    },
    /** Gallery cards with a cover preview (A4, current language). */
    filteredCards(): Array<TemplateSummary & { preview: Panel; previewSize: Size }> {
      const locale = useSettingsStore().locale
      return this.filtered.map((sum) => {
        const b = findBuiltIn(sum.id)
        if (b) {
          const p = instantiateBuiltIn(b, { name: sum.name, paperSize: 'A4', locale })
          return { ...sum, preview: p.panels[0], previewSize: panelSize('A4', p.foldType, p.orientation, 0) }
        }
        const c = this.custom.find((t) => t.id === sum.id)!
        return { ...sum, preview: c.panels[0], previewSize: panelSize(c.paperSize, c.foldType, c.orientation, 0) }
      })
    },
    summaryById(): (id: string) => TemplateSummary | undefined {
      return (id) => this.all.find((t) => t.id === id)
    },
  },
  actions: {
    async load(force = false) {
      if (this.loaded && !force) return
      try {
        this.custom = await repository.listTemplates()
      } catch {
        useNotificationsStore().error('notify.loadFailed')
      }
      this.loaded = true
    },
    setFilters(f: { category?: CategoryFilter; fold?: FoldFilter }) {
      if (f.category) this.categoryFilter = f.category
      if (f.fold) this.foldFilter = f.fold
    },
    /** REQ-TPL-04, REQ-TPL-08, REQ-I18N-04 */
    instantiate(id: string, opts: { name: string; paperSize: PaperSize }): Pamphlet | null {
      const b = findBuiltIn(id)
      if (b) return instantiateBuiltIn(b, { ...opts, locale: useSettingsStore().locale })
      const c = this.custom.find((t) => t.id === id)
      return c ? instantiateCustom(c, opts) : null
    },
    /** REQ-TPL-05 */
    async saveFromPamphlet(p: Pamphlet, name: string): Promise<Validation> {
      const v = validateName(name)
      if (!v.valid) return v
      const tpl = templateFromPamphlet(p, name)
      try {
        await repository.saveTemplate(tpl)
      } catch {
        useNotificationsStore().error('notify.saveFailed')
        return { valid: false, error: 'notify.saveFailed' }
      }
      this.custom.push(tpl)
      useNotificationsStore().success('notify.templateSaved', { name: tpl.name })
      return v
    },
    openSaveDialog(defaultName: string) {
      this.saveDialog = { name: defaultName, error: null }
    },
    setSaveName(name: string) {
      if (this.saveDialog) this.saveDialog = { name, error: null }
    },
    closeSaveDialog() {
      this.saveDialog = null
    },
    async commitSaveDialog(p: Pamphlet): Promise<boolean> {
      if (!this.saveDialog) return false
      const v = await this.saveFromPamphlet(p, this.saveDialog.name)
      if (!v.valid) {
        this.saveDialog = { ...this.saveDialog, error: v }
        return false
      }
      this.saveDialog = null
      return true
    },
    /** REQ-TPL-06: built-in templates cannot be deleted. */
    async remove(id: string): Promise<boolean> {
      const notify = useNotificationsStore()
      if (findBuiltIn(id)) {
        notify.error('notify.builtInDelete')
        return false
      }
      const tpl = this.custom.find((t) => t.id === id)
      if (!tpl) return false
      const ok = await useDialogsStore().ask({ key: 'confirm.deleteTemplate', params: { name: tpl.name }, danger: true })
      if (!ok) return false
      try {
        await repository.deleteTemplate(id)
      } catch {
        notify.error('notify.saveFailed')
        return false
      }
      this.custom = this.custom.filter((t) => t.id !== id)
      notify.success('notify.templateDeleted')
      return true
    },
    /** REQ-TPL-07 */
    exportTemplate(id: string) {
      const tpl = this.custom.find((t) => t.id === id)
      if (tpl) downloadText(serializeTemplate(tpl), `${safeFileName(tpl.name)}.template.json`)
    },
    async importFile(file: Blob): Promise<string | null> {
      const notify = useNotificationsStore()
      const r = parseTemplateFile(await readAsText(file).catch(() => ''))
      if (!r.ok) {
        notify.error(r.error)
        return null
      }
      try {
        await repository.saveTemplate(r.value)
      } catch {
        notify.error('notify.saveFailed')
        return null
      }
      this.custom.push(r.value)
      notify.success('import.templateSuccess', { name: r.value.name })
      return r.value.id
    },
  },
})
