<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { FlipEdge, PrintMode } from '@/domain/types'

export interface PreviewSlot {
  label: string
  widthPct: number
  rotated: boolean
}
export interface PreviewPage {
  title: string
  aspect: number
  slots: PreviewSlot[]
}
export interface InstructionView {
  key: string
  params?: Record<string, string | number>
}

defineProps<{
  mode: PrintMode
  flipEdge: FlipEdge
  foldMarks: boolean
  dpi: number
  dpiOptions: readonly number[]
  hasFolds: boolean
  readingOrder: boolean
  backsRotated: boolean
  finisherSameAsManual: boolean
  pages: PreviewPage[]
  instructions: InstructionView[]
  running: boolean
  progress: { done: number; total: number }
}>()
const emit = defineEmits<{
  update: [opts: Partial<{ mode: PrintMode; flipEdge: FlipEdge; foldMarks: boolean; dpi: number }>]
  export: []
  close: []
}>()
const { t } = useI18n()
</script>

<template>
  <div class="backdrop" @click.self="emit('close')">
    <div class="dialog wide" role="dialog" aria-modal="true" aria-labelledby="export-title" data-testid="export-dialog">
      <header class="dialog-head">
        <h2 id="export-title">{{ t('export.title') }}</h2>
        <button type="button" class="ghost" :aria-label="t('common.close')" @click="emit('close')">✕</button>
      </header>
      <div class="cols">
        <section>
          <fieldset>
            <legend>{{ t('export.mode') }}</legend>
            <label class="radio">
              <input type="radio" name="mode" value="manual" data-testid="mode-manual" :checked="mode === 'manual'" @change="emit('update', { mode: 'manual' })" />
              <span><b>{{ t('export.manual') }}</b><br /><small>{{ t('export.manualHelp') }}</small></span>
            </label>
            <label class="radio">
              <input type="radio" name="mode" value="finisher" data-testid="mode-finisher" :checked="mode === 'finisher'" @change="emit('update', { mode: 'finisher' })" />
              <span><b>{{ t('export.finisher') }}</b><br /><small>{{ t('export.finisherHelp') }}</small></span>
            </label>
            <p v-if="mode === 'finisher' && finisherSameAsManual" class="muted" data-testid="finisher-same-note">{{ t('export.finisherSameAsManual') }}</p>
          </fieldset>

          <fieldset v-if="!readingOrder">
            <legend>{{ t('export.flipEdge') }}</legend>
            <label class="radio"><input type="radio" name="flip" data-testid="flip-short" :checked="flipEdge === 'short'" @change="emit('update', { flipEdge: 'short' })" />{{ t('export.short') }}</label>
            <label class="radio"><input type="radio" name="flip" data-testid="flip-long" :checked="flipEdge === 'long'" @change="emit('update', { flipEdge: 'long' })" />{{ t('export.long') }}</label>
            <p v-if="backsRotated" class="muted" data-testid="rotated-note">{{ t('export.rotatedNote') }}</p>
          </fieldset>

          <fieldset>
            <legend>{{ t('export.options') }}</legend>
            <label v-if="hasFolds && mode === 'manual'" class="check">
              <input type="checkbox" data-testid="fold-marks" :checked="foldMarks" @change="emit('update', { foldMarks: ($event.target as HTMLInputElement).checked })" />
              {{ t('export.foldMarks') }}
            </label>
            <label class="field">
              <span class="field-label">{{ t('export.dpi') }}</span>
              <select data-testid="dpi" :value="dpi" @change="emit('update', { dpi: Number(($event.target as HTMLSelectElement).value) })">
                <option v-for="d in dpiOptions" :key="d" :value="d">{{ d }} DPI</option>
              </select>
            </label>
          </fieldset>

          <h3>{{ t('export.instructions') }}</h3>
          <ol class="instructions" data-testid="instructions">
            <li v-for="(ins, i) in instructions" :key="i">{{ t(ins.key, ins.params ?? {}) }}</li>
          </ol>
        </section>

        <section>
          <h3>{{ t('export.preview') }} <small class="muted" data-testid="page-count-label">({{ t('export.pages', { n: pages.length }) }})</small></h3>
          <div class="preview" data-testid="export-preview">
            <figure v-for="(p, i) in pages" :key="i" class="sheet" data-testid="preview-page">
              <div class="paper" :style="{ aspectRatio: String(p.aspect) }">
                <div
                  v-for="(s, j) in p.slots"
                  :key="j"
                  class="slot"
                  :class="{ rotated: s.rotated }"
                  data-testid="preview-slot"
                  :style="{ width: `${s.widthPct}%` }"
                >
                  <span>{{ s.label }}</span>
                </div>
              </div>
              <figcaption>{{ p.title }}</figcaption>
            </figure>
          </div>
        </section>
      </div>
      <footer class="dialog-foot">
        <span v-if="running" class="muted" role="status" data-testid="export-progress">
          {{ t('export.progress', { done: progress.done, total: progress.total }) }}
        </span>
        <button type="button" class="ghost" @click="emit('close')">{{ t('common.cancel') }}</button>
        <button type="button" class="primary" data-testid="download-pdf" :disabled="running" @click="emit('export')">
          {{ running ? t('export.working') : t('export.download') }}
        </button>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.cols {
  display: grid;
  grid-template-columns: minmax(280px, 1fr) minmax(280px, 1.2fr);
  gap: 20px;
  overflow: auto;
}
fieldset {
  border: 1px solid var(--border);
  border-radius: 8px;
  margin: 0 0 12px;
  padding: 8px 12px;
}
.radio {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  margin: 4px 0;
}
.instructions {
  padding-left: 1.2em;
  font-size: 0.9rem;
}
.instructions li {
  margin-bottom: 4px;
}
.preview {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 12px;
  max-height: 55vh;
  overflow: auto;
}
.sheet {
  margin: 0;
}
.paper {
  display: flex;
  background: #fff;
  border: 1px solid #999;
  box-shadow: 0 1px 3px rgb(0 0 0 / 0.2);
}
.slot {
  display: grid;
  place-items: center;
  border-right: 1px dashed #aaa;
  font-size: 0.7rem;
  text-align: center;
  padding: 2px;
  box-sizing: border-box;
}
.slot:last-child {
  border-right: none;
}
.slot.rotated span {
  transform: rotate(180deg);
}
figcaption {
  font-size: 0.75rem;
  color: var(--muted);
  margin-top: 4px;
}
</style>
