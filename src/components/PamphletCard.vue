<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { FoldType, Panel, PaperSize, Size } from '@/domain/types'
import PanelThumbnail from './PanelThumbnail.vue'

defineProps<{
  id: string
  name: string
  paperSize: PaperSize
  foldType: FoldType
  panelCount: number
  updatedAt: number
  cover: Panel
  coverSize: Size
  renaming: { name: string; error: string | null } | null
}>()
const emit = defineEmits<{
  open: []
  'start-rename': []
  'rename-input': [name: string]
  'rename-commit': []
  'rename-cancel': []
  duplicate: []
  export: []
  delete: []
}>()
const { t, d } = useI18n()
</script>

<template>
  <article class="card" data-testid="pamphlet-card" :data-pamphlet-id="id">
    <button type="button" class="preview" :aria-label="t('library.open', { name })" data-testid="open-pamphlet" @click="emit('open')">
      <PanelThumbnail :panel="cover" :size="coverSize" :max-width="150" :max-height="170" />
    </button>
    <div class="body">
      <form v-if="renaming" class="rename" @submit.prevent="emit('rename-commit')">
        <input
          :value="renaming.name"
          data-testid="rename-input"
          :aria-label="t('common.rename')"
          autofocus
          @input="emit('rename-input', ($event.target as HTMLInputElement).value)"
          @keydown.esc="emit('rename-cancel')"
        />
        <button type="submit" class="primary" data-testid="rename-save">{{ t('common.save') }}</button>
        <button type="button" class="ghost" @click="emit('rename-cancel')">{{ t('common.cancel') }}</button>
        <span v-if="renaming.error" class="field-error" role="alert" data-testid="rename-error">{{ renaming.error }}</span>
      </form>
      <h3 v-else class="name" data-testid="pamphlet-name">{{ name }}</h3>
      <p class="meta" data-testid="pamphlet-meta">
        {{ paperSize }} · {{ t(`fold.${foldType}`) }} · {{ t('library.panelCount', { n: panelCount }) }}
      </p>
      <p class="meta muted">{{ t('library.updated', { date: d(new Date(updatedAt), 'short') }) }}</p>
      <div class="actions">
        <button type="button" class="primary" data-testid="card-open" @click="emit('open')">{{ t('common.open') }}</button>
        <button type="button" data-testid="card-rename" @click="emit('start-rename')">{{ t('common.rename') }}</button>
        <button type="button" data-testid="card-duplicate" @click="emit('duplicate')">{{ t('common.duplicate') }}</button>
        <button type="button" data-testid="card-export" @click="emit('export')">{{ t('common.export') }}</button>
        <button type="button" class="danger" data-testid="card-delete" @click="emit('delete')">{{ t('common.delete') }}</button>
      </div>
    </div>
  </article>
</template>

<style scoped>
.card {
  display: flex;
  gap: 14px;
  padding: 14px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
}
.preview {
  padding: 0;
  border: none;
  background: transparent;
  cursor: pointer;
}
.body {
  min-width: 0;
  flex: 1;
}
.name {
  margin: 0 0 4px;
  font-size: 1.05rem;
  overflow-wrap: anywhere;
}
.meta {
  margin: 0 0 2px;
  font-size: 0.85rem;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 10px;
}
.rename {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-bottom: 6px;
}
.rename input {
  flex: 1;
  min-width: 120px;
}
.rename .field-error {
  flex-basis: 100%;
}
</style>
