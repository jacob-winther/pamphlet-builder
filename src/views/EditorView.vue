<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import EditorCanvas from '@/components/EditorCanvas.vue'
import EditorToolbar from '@/components/EditorToolbar.vue'
import ExportDialog, { type PreviewPage } from '@/components/ExportDialog.vue'
import PanelNavigator from '@/components/PanelNavigator.vue'
import PropertiesPanel, { type PropertyCommand, type TableOp } from '@/components/PropertiesPanel.vue'
import TextPromptDialog from '@/components/TextPromptDialog.vue'
import { finisherUsesReadingOrder } from '@/domain/imposition'
import { PAPER_SIZES, SAFE_MARGIN_MM } from '@/domain/paper'
import type { PaperSize } from '@/domain/types'
import { useEditorStore } from '@/stores/editor'
import { DPI_OPTIONS, useExporterStore } from '@/stores/exporter'
import { useLibraryStore } from '@/stores/library'
import { useDialogsStore } from '@/stores/dialogs'
import { useTemplatesStore } from '@/stores/templates'

const editor = useEditorStore()
const exporter = useExporterStore()
const library = useLibraryStore()
const templates = useTemplatesStore()
const dialogs = useDialogsStore()
const route = useRoute()
const { t } = useI18n()

const notFound = ref(false)
const effectiveZoom = ref(1)
const nameText = ref('')

async function load() {
  notFound.value = !(await editor.open(String(route.params.id)))
  nameText.value = editor.pamphlet?.name ?? ''
}
onMounted(() => {
  void load()
  void templates.load()
  window.addEventListener('keydown', onKey)
  window.addEventListener('copy', onCopy)
  window.addEventListener('paste', onPaste)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('copy', onCopy)
  window.removeEventListener('paste', onPaste)
  void editor.close()
})
watch(() => route.params.id, load)
// Keep the name field in step when the name changes elsewhere (undo, WebMCP update_pamphlet).
watch(
  () => editor.pamphlet?.name,
  (n) => {
    if (n !== undefined) nameText.value = n
  },
)

const isEditable = (t: EventTarget | null) => {
  const el = t as HTMLElement | null
  return !!el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable)
}
const modalOpen = () => exporter.open || !!templates.saveDialog || !!dialogs.confirm

function onKey(e: KeyboardEvent) {
  if (exporter.open || templates.saveDialog) return
  if (editor.handleShortcut({ key: e.key, ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey, inInput: isEditable(e.target) })) e.preventDefault()
}

/** REQ-EDT-10/ELM-07: copying an element replaces the system clipboard, so the newest copy is pasted. */
function onCopy(e: ClipboardEvent) {
  if (modalOpen() || isEditable(e.target) || !editor.selected) return
  const el = editor.selected
  if (!editor.copySelected()) return
  e.clipboardData?.setData('text/plain', el.type === 'text' ? el.text : '')
  e.preventDefault()
}

/** REQ-ELM-07: paste an image from the system clipboard, or else the element copied in the editor. */
function onPaste(e: ClipboardEvent) {
  if (modalOpen() || isEditable(e.target) || !e.clipboardData) return
  const files = [...e.clipboardData.items].filter((i) => i.kind === 'file').map((i) => i.getAsFile()).filter((f): f is File => !!f)
  if (files.length === 0) files.push(...e.clipboardData.files)
  if (!files.some((f) => f.type.startsWith('image/')) && !editor.clipboard) return
  e.preventDefault()
  void editor.pasteFromClipboard(files)
}

const labelText = (i: number) => {
  const l = editor.labels[i]
  return l ? t(l.key, l.params ?? {}) : ''
}
const labels = computed(() => editor.labels.map((_, i) => labelText(i)))
const errorsView = computed(() => editor.fieldErrors)
const errMsg = (k: string) => {
  const e = editor.fieldErrors[k]
  return e ? t(e.error, e.params ?? {}) : null
}

function onZoom(dir: 1 | -1 | 0) {
  if (dir === 0) editor.setZoom('fit')
  else editor.zoomStep(dir, effectiveZoom.value)
}

function onCommand(cmd: PropertyCommand) {
  if (cmd === 'delete') editor.deleteSelected()
  else if (cmd === 'duplicate') editor.duplicateSelected()
  else editor.layer(cmd)
}

function onTableOp(op: TableOp) {
  if (editor.selectedId) editor.tableEdit(editor.selectedId, op)
}

function commitName() {
  if (!editor.rename(nameText.value)) return
  nameText.value = editor.pamphlet?.name ?? ''
}

/* ----- export preview mapping ----- */
const previewPages = computed<PreviewPage[]>(() =>
  exporter.pages.map((pg) => ({
    title: exporter.readingOrder
      ? t('export.pageN', { n: pg.slots[0].panelIndex + 1 })
      : t('export.sheetSide', { n: pg.sheet + 1, side: t(`export.${pg.side}`) }),
    aspect: pg.width / pg.height,
    slots: pg.slots.map((s) => ({ label: labelText(s.panelIndex), widthPct: (s.width / pg.width) * 100, rotated: s.rotated })),
  })),
)
const finisherSameAsManual = computed(() => !!editor.pamphlet && !finisherUsesReadingOrder(editor.pamphlet.foldType))
const saveStateText = computed(() => t(`editor.save_${editor.saveState}`))
</script>

<template>
  <main v-if="notFound" class="page">
    <h1>{{ t('editor.notFound') }}</h1>
    <RouterLink to="/" class="button">{{ t('editor.backToLibrary') }}</RouterLink>
  </main>

  <div v-else-if="editor.pamphlet && editor.panel" class="editor" data-testid="editor">
    <div class="doc-bar">
      <RouterLink to="/" class="ghost button" data-testid="back-to-library">← {{ t('nav.library') }}</RouterLink>
      <label class="name-field" :class="{ invalid: !!errMsg('name') }">
        <span class="sr-only">{{ t('newPamphlet.name') }}</span>
        <input v-model="nameText" data-testid="doc-name" @keydown.enter.prevent="commitName" @blur="commitName" />
        <span v-if="errMsg('name')" class="field-error" role="alert" data-testid="doc-name-error">{{ errMsg('name') }}</span>
      </label>
      <span class="badge-info" data-testid="doc-format">{{ t(`fold.${editor.pamphlet.foldType}`) }}</span>
      <label class="field inline">
        <span class="sr-only">{{ t('newPamphlet.paperSize') }}</span>
        <select data-testid="doc-paper" :value="editor.pamphlet.paperSize" @change="editor.changePaperSize(($event.target as HTMLSelectElement).value as PaperSize)">
          <option v-for="p in PAPER_SIZES" :key="p" :value="p">{{ p }}</option>
        </select>
      </label>
      <span class="save-state" :class="editor.saveState" data-testid="save-state" role="status">{{ saveStateText }}</span>
      <span class="spacer" />
      <button type="button" data-testid="save-as-template" @click="templates.openSaveDialog(editor.pamphlet.name)">{{ t('editor.saveTemplate') }}</button>
      <button type="button" data-testid="export-json" @click="library.exportFile(editor.pamphlet.id)">{{ t('editor.exportJson') }}</button>
      <button type="button" class="primary" data-testid="open-export" @click="exporter.openDialog()">{{ t('editor.exportPdf') }}</button>
    </div>

    <EditorToolbar
      :can-undo="editor.canUndo"
      :can-redo="editor.canRedo"
      :zoom-percent="Math.round(effectiveZoom * 100)"
      :is-fit="editor.zoom === 'fit'"
      :show-grid="editor.showGrid"
      :snap-to-grid="editor.snapToGrid"
      :show-safe-area="editor.showSafeArea"
      @add="editor.addElement($event)"
      @add-image="editor.addImage($event)"
      @undo="editor.undo()"
      @redo="editor.redo()"
      @zoom="onZoom"
      @toggle="editor.toggle($event)"
    />

    <div class="body">
      <PanelNavigator
        :panels="editor.panels"
        :sizes="editor.panelSizes"
        :labels="labels"
        :active="editor.activePanel"
        :is-booklet="editor.isBooklet"
        :page-count-error="errMsg('pageCount')"
        @select="editor.selectPanel($event)"
        @set-page-count="editor.setPageCount($event)"
      />
      <EditorCanvas
        :panel="editor.panel"
        :size="editor.panelSize"
        :zoom="editor.zoom"
        :selected-id="editor.selectedId"
        :show-grid="editor.showGrid"
        :show-safe-area="editor.showSafeArea"
        :safe-margin="SAFE_MARGIN_MM"
        @select="editor.select($event)"
        @gesture-start="editor.beginGesture($event)"
        @drag="(id, dx, dy) => editor.dragTo(id, dx, dy)"
        @resize="(id, h, dx, dy, keep) => editor.resizeTo(id, h, dx, dy, keep)"
        @rotate="(id, a, snap) => editor.rotateTo(id, a, snap)"
        @gesture-end="editor.endGesture()"
        @effective-zoom="effectiveZoom = $event"
      />
      <PropertiesPanel
        :element="editor.selected"
        :status="editor.selectedStatus"
        :errors="errorsView"
        :panel-background="editor.panel.background"
        :panel-label="labelText(editor.activePanel)"
        @update="(f, v) => editor.selectedId && editor.updateElement(editor.selectedId, { [f]: v })"
        @command="onCommand"
        @table-op="onTableOp"
        @cell="(r, c, v) => editor.selectedId && editor.setCell(editor.selectedId, r, c, v)"
        @replace-image="editor.selectedId && editor.replaceImage(editor.selectedId, $event)"
        @panel-background="editor.setPanelBackground($event)"
      />
    </div>

    <ExportDialog
      v-if="exporter.open"
      :mode="exporter.mode"
      :flip-edge="exporter.flipEdge"
      :fold-marks="exporter.foldMarks"
      :dpi="exporter.dpi"
      :dpi-options="DPI_OPTIONS"
      :has-folds="exporter.hasFolds"
      :reading-order="exporter.readingOrder"
      :backs-rotated="exporter.backsRotated"
      :finisher-same-as-manual="finisherSameAsManual"
      :pages="previewPages"
      :instructions="exporter.instructions"
      :running="exporter.running"
      :progress="exporter.progress"
      @update="exporter.setOptions($event as Parameters<typeof exporter.setOptions>[0])"
      @export="exporter.exportPdf()"
      @close="exporter.closeDialog()"
    />

    <TextPromptDialog
      v-if="templates.saveDialog"
      testid="save-template-dialog"
      :title="t('editor.saveTemplate')"
      :label="t('templates.templateName')"
      :value="templates.saveDialog.name"
      :error="templates.saveDialog.error && !templates.saveDialog.error.valid ? t(templates.saveDialog.error.error, templates.saveDialog.error.params ?? {}) : null"
      @input="templates.setSaveName($event)"
      @submit="templates.commitSaveDialog(editor.pamphlet)"
      @cancel="templates.closeSaveDialog()"
    />
  </div>
  <main v-else class="page"><p class="muted">{{ t('common.loading') }}</p></main>
</template>

<style scoped>
.editor {
  display: grid;
  grid-template-rows: auto auto 1fr;
  height: calc(100vh - 52px);
  min-height: 0;
}
.doc-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  flex-wrap: wrap;
}
.name-field input {
  font-weight: 600;
  font-size: 1rem;
  min-width: 240px;
}
.name-field {
  position: relative;
}
.name-field .field-error {
  position: absolute;
  top: 100%;
  left: 0;
  white-space: nowrap;
  z-index: 2;
}
.spacer {
  flex: 1;
}
.badge-info {
  font-size: 0.8rem;
  padding: 3px 10px;
  border-radius: 99px;
  background: var(--accent-soft);
  color: var(--accent);
}
.save-state {
  font-size: 0.8rem;
  color: var(--muted);
}
.save-state.error {
  color: #b3261e;
  font-weight: 600;
}
.body {
  display: grid;
  grid-template-columns: 190px minmax(0, 1fr) 300px;
  min-height: 0;
}
.inline {
  margin: 0;
}
</style>
