<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Panel, Size } from '@/domain/types'
import PanelThumbnail from './PanelThumbnail.vue'

const props = defineProps<{
  panels: Panel[]
  sizes: Size[]
  labels: string[]
  active: number
  isBooklet: boolean
  pageCountError: string | null
}>()
const emit = defineEmits<{ select: [index: number]; 'set-page-count': [n: number] }>()
const { t } = useI18n()

const count = ref(String(props.panels.length))
watch(
  () => props.panels.length,
  (n) => (count.value = String(n)),
)
function commitCount() {
  // v-model on a number input yields a number (or '' when empty).
  const raw = String(count.value).trim()
  const n = raw === '' ? NaN : Number(raw)
  if (n !== props.panels.length) emit('set-page-count', n)
}
</script>

<template>
  <nav class="navigator" :aria-label="t('editor.panels')">
    <h2>{{ t('editor.panels') }}</h2>
    <div v-if="isBooklet" class="pages">
      <label class="field" :class="{ invalid: !!pageCountError }">
        <span class="field-label">{{ t('newPamphlet.pageCount') }}</span>
        <span class="row">
          <input v-model="count" data-testid="page-count" type="number" min="8" max="64" step="4" @keydown.enter.prevent="commitCount" />
          <button type="button" data-testid="apply-page-count" @click="commitCount">{{ t('common.apply') }}</button>
        </span>
        <span v-if="pageCountError" class="field-error" role="alert" data-testid="page-count-error">{{ pageCountError }}</span>
      </label>
    </div>
    <ol class="list">
      <li v-for="(p, i) in panels" :key="p.id">
        <button
          type="button"
          class="item"
          :class="{ active: i === active }"
          :aria-current="i === active ? 'true' : undefined"
          :data-testid="`panel-tab-${i}`"
          @click="emit('select', i)"
        >
          <PanelThumbnail :panel="p" :size="sizes[i]" :max-width="70" :max-height="90" />
          <span class="label">{{ labels[i] }}</span>
        </button>
      </li>
    </ol>
  </nav>
</template>

<style scoped>
.navigator {
  overflow-y: auto;
  border-right: 1px solid var(--border);
  background: var(--surface);
  padding: 10px;
}
h2 {
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
  margin: 0 0 8px;
}
.list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  gap: 6px;
}
.item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 6px;
  background: transparent;
  border: 2px solid transparent;
  border-radius: 8px;
  text-align: left;
}
.item.active {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.label {
  font-size: 0.85rem;
}
.row {
  display: flex;
  gap: 4px;
}
.row input {
  width: 4.5em;
}
.pages {
  margin-bottom: 10px;
}
</style>
