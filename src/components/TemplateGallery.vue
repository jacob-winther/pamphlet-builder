<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { FoldType, Panel, Size, TemplateCategory, TemplateSummary } from '@/domain/types'
import PanelThumbnail from './PanelThumbnail.vue'

export interface TemplateCardView extends TemplateSummary {
  preview: Panel
  previewSize: Size
}

defineProps<{
  templates: TemplateCardView[]
  categories: readonly TemplateCategory[]
  folds: readonly FoldType[]
  category: string
  fold: string
}>()
const emit = defineEmits<{
  filter: [f: { category?: string; fold?: string }]
  use: [id: string]
  delete: [id: string]
  export: [id: string]
  import: [file: File]
}>()
const { t } = useI18n()

function onImport(e: Event) {
  const input = e.target as HTMLInputElement
  const f = input.files?.[0]
  if (f) emit('import', f)
  input.value = ''
}
</script>

<template>
  <section>
    <div class="filters">
      <div class="chips" role="group" :aria-label="t('templates.category')">
        <button type="button" data-testid="filter-category-all" :aria-pressed="category === 'all'" @click="emit('filter', { category: 'all' })">
          {{ t('templates.all') }}
        </button>
        <button
          v-for="c in categories"
          :key="c"
          type="button"
          :data-testid="`filter-category-${c}`"
          :aria-pressed="category === c"
          @click="emit('filter', { category: c })"
        >
          {{ t(`categories.${c}`) }}
        </button>
      </div>
      <label class="field inline">
        <span class="field-label">{{ t('templates.foldFilter') }}</span>
        <select data-testid="filter-fold" :value="fold" @change="emit('filter', { fold: ($event.target as HTMLSelectElement).value })">
          <option value="all">{{ t('templates.allFolds') }}</option>
          <option v-for="f in folds" :key="f" :value="f">{{ t(`fold.${f}`) }}</option>
        </select>
      </label>
      <label class="button">
        {{ t('templates.import') }}
        <input type="file" accept=".json,application/json" data-testid="import-template" hidden @change="onImport" />
      </label>
    </div>

    <p v-if="templates.length === 0" class="muted" data-testid="templates-empty">{{ t('templates.empty') }}</p>
    <div class="grid">
      <article v-for="tpl in templates" :key="tpl.id" class="tcard" data-testid="template-card" :data-template-id="tpl.id">
        <div class="tprev">
          <PanelThumbnail :panel="tpl.preview" :size="tpl.previewSize" :max-width="160" :max-height="190" />
        </div>
        <h3 data-testid="template-name">{{ tpl.name }}</h3>
        <p class="tmeta">
          <span class="badge" data-testid="template-category">{{ t(`categories.${tpl.category}`) }}</span>
          <span class="badge alt" data-testid="template-fold">{{ t(`fold.${tpl.foldType}`) }}</span>
        </p>
        <p class="muted small">{{ tpl.description }}</p>
        <div class="actions">
          <button type="button" class="primary" data-testid="use-template" @click="emit('use', tpl.id)">{{ t('templates.use') }}</button>
          <template v-if="!tpl.builtIn">
            <button type="button" data-testid="export-template" @click="emit('export', tpl.id)">{{ t('common.export') }}</button>
            <button type="button" class="danger" data-testid="delete-template" @click="emit('delete', tpl.id)">{{ t('common.delete') }}</button>
          </template>
        </div>
      </article>
    </div>
  </section>
</template>

<style scoped>
.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: flex-end;
  margin-bottom: 18px;
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.chips button[aria-pressed='true'] {
  background: var(--accent);
  color: #fff;
  border-color: var(--accent);
}
.inline {
  margin: 0;
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 16px;
}
.tcard {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 14px;
  display: flex;
  flex-direction: column;
}
.tprev {
  display: grid;
  place-items: center;
  background: #e8ecea;
  border-radius: 8px;
  padding: 12px;
  min-height: 200px;
}
h3 {
  font-size: 1rem;
  margin: 10px 0 4px;
}
.tmeta {
  display: flex;
  gap: 6px;
  margin: 0 0 6px;
}
.badge {
  font-size: 0.72rem;
  padding: 2px 8px;
  border-radius: 99px;
  background: var(--accent-soft);
  color: var(--accent);
}
.badge.alt {
  background: #f4ead0;
  color: #7a5c12;
}
.small {
  font-size: 0.82rem;
  flex: 1;
}
.actions {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}
</style>
