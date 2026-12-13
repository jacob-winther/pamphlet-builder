<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { NewElementKind } from '@/domain/factory'

export type ToolbarToggle = 'showGrid' | 'snapToGrid' | 'showSafeArea'

defineProps<{
  canUndo: boolean
  canRedo: boolean
  zoomPercent: number
  isFit: boolean
  showGrid: boolean
  snapToGrid: boolean
  showSafeArea: boolean
}>()
const emit = defineEmits<{
  add: [kind: NewElementKind]
  'add-image': [file: File]
  undo: []
  redo: []
  zoom: [dir: 1 | -1 | 0]
  toggle: [flag: ToolbarToggle]
}>()
const { t } = useI18n()
const KINDS: Exclude<NewElementKind, 'image'>[] = ['text', 'rect', 'ellipse', 'line', 'qr', 'table']
const ICONS: Record<string, string> = { text: 'T', rect: '▭', ellipse: '◯', line: '╱', qr: '▦', table: '▤' }

function onFile(e: Event) {
  const input = e.target as HTMLInputElement
  const f = input.files?.[0]
  if (f) emit('add-image', f)
  input.value = ''
}
</script>

<template>
  <div class="toolbar" role="toolbar" :aria-label="t('editor.toolbar')">
    <div class="group">
      <button
        v-for="k in KINDS"
        :key="k"
        type="button"
        :data-testid="`add-${k}`"
        :title="t(`editor.add_${k}`)"
        @click="emit('add', k)"
      >
        <span class="icon" aria-hidden="true">{{ ICONS[k] }}</span>{{ t(`elements.${k}`) }}
      </button>
      <label class="button" :title="t('editor.add_image')">
        <span class="icon" aria-hidden="true">🖼</span>{{ t('elements.image') }}
        <input type="file" data-testid="add-image" accept="image/png,image/jpeg,image/webp,image/gif" hidden @change="onFile" />
      </label>
    </div>
    <div class="group">
      <button type="button" data-testid="undo" :disabled="!canUndo" :title="t('editor.undo')" @click="emit('undo')">↶</button>
      <button type="button" data-testid="redo" :disabled="!canRedo" :title="t('editor.redo')" @click="emit('redo')">↷</button>
    </div>
    <div class="group">
      <button type="button" data-testid="zoom-out" :title="t('editor.zoomOut')" @click="emit('zoom', -1)">−</button>
      <span class="zoom" data-testid="zoom-level">{{ zoomPercent }}%</span>
      <button type="button" data-testid="zoom-in" :title="t('editor.zoomIn')" @click="emit('zoom', 1)">+</button>
      <button type="button" data-testid="zoom-fit" :aria-pressed="isFit" @click="emit('zoom', 0)">{{ t('editor.fit') }}</button>
    </div>
    <div class="group">
      <label class="check"><input type="checkbox" data-testid="toggle-safe" :checked="showSafeArea" @change="emit('toggle', 'showSafeArea')" />{{ t('editor.safeArea') }}</label>
      <label class="check"><input type="checkbox" data-testid="toggle-grid" :checked="showGrid" @change="emit('toggle', 'showGrid')" />{{ t('editor.grid') }}</label>
      <label class="check"><input type="checkbox" data-testid="toggle-snap" :checked="snapToGrid" @change="emit('toggle', 'snapToGrid')" />{{ t('editor.snap') }}</label>
    </div>
  </div>
</template>

<style scoped>
.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  align-items: center;
  padding: 6px 12px;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
}
.group {
  display: flex;
  gap: 4px;
  align-items: center;
}
.icon {
  margin-right: 4px;
}
.zoom {
  min-width: 3.5em;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.check {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 0.85rem;
}
</style>
