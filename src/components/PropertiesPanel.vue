<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { MarginStatus } from '@/domain/geometry'
import type { PamphletElement } from '@/domain/types'
import ColorField from './ColorField.vue'
import NumberField from './NumberField.vue'

export interface FieldErrorView {
  error: string
  params?: Record<string, string | number>
}

export type PropertyCommand = 'delete' | 'duplicate' | 'forward' | 'backward' | 'front' | 'back'
export type TableOp = 'addRow' | 'removeRow' | 'addCol' | 'removeCol'

const props = defineProps<{
  element: PamphletElement | null
  status: MarginStatus | null
  errors: Record<string, FieldErrorView>
  panelBackground: string
  panelLabel: string
}>()

const emit = defineEmits<{
  update: [field: string, value: unknown]
  command: [cmd: PropertyCommand]
  'table-op': [op: TableOp]
  cell: [row: number, col: number, value: string]
  'replace-image': [file: File]
  'panel-background': [color: string]
}>()

const { t } = useI18n()
const err = (f: string) => (props.errors[f] ? t(props.errors[f].error, props.errors[f].params ?? {}) : null)
const el = computed(() => props.element)
const ro = computed(() => !!el.value?.locked)
const FONTS = ['sans', 'serif', 'mono', 'rounded', 'condensed', 'display'] as const
const up = (field: string, value: unknown) => emit('update', field, value)
const pct = (v: number) => Math.round(v * 100)

function onImage(e: Event) {
  const input = e.target as HTMLInputElement
  const f = input.files?.[0]
  if (f) emit('replace-image', f)
  input.value = ''
}
</script>

<template>
  <aside class="props" data-testid="properties-panel" :aria-label="t('props.title')">
    <template v-if="!el">
      <h2>{{ panelLabel }}</h2>
      <p class="muted" data-testid="no-selection">{{ t('props.noSelection') }}</p>
      <ColorField
        :label="t('props.panelBackground')"
        :value="panelBackground"
        testid="prop-panel-background"
        :error="err('panelBackground')"
        @commit="emit('panel-background', $event)"
      />
    </template>

    <template v-else>
      <h2>{{ t(`elements.${el.type === 'shape' ? el.shape : el.type}`) }}</h2>

      <p v-if="status === 'margin'" class="warning" role="status" data-testid="margin-warning">⚠ {{ t('props.marginWarning') }}</p>
      <p v-else-if="status === 'outside'" class="warning" role="status" data-testid="margin-warning">⚠ {{ t('props.outsideWarning') }}</p>

      <label class="check">
        <input type="checkbox" data-testid="prop-locked" :checked="el.locked" @change="up('locked', ($event.target as HTMLInputElement).checked)" />
        {{ t('props.locked') }}
      </label>

      <fieldset>
        <legend>{{ t('props.geometry') }}</legend>
        <div class="grid2">
          <NumberField :label="t('props.x')" unit="mm" :value="el.x" testid="prop-x" :error="err('x')" :disabled="ro" @commit="up('x', $event)" />
          <NumberField :label="t('props.y')" unit="mm" :value="el.y" testid="prop-y" :error="err('y')" :disabled="ro" @commit="up('y', $event)" />
          <NumberField :label="t('props.width')" unit="mm" :value="el.width" testid="prop-width" :error="err('width')" :disabled="ro" @commit="up('width', $event)" />
          <NumberField :label="t('props.height')" unit="mm" :value="el.height" testid="prop-height" :error="err('height')" :disabled="ro" @commit="up('height', $event)" />
          <NumberField :label="t('props.rotation')" unit="°" :value="el.rotation" testid="prop-rotation" :error="err('rotation')" :disabled="ro" @commit="up('rotation', $event)" />
        </div>
      </fieldset>

      <!-- Text -->
      <fieldset v-if="el.type === 'text'">
        <legend>{{ t('props.text') }}</legend>
        <label class="field">
          <span class="field-label">{{ t('props.content') }}</span>
          <textarea data-testid="prop-text" rows="5" :value="el.text" :disabled="ro" @change="up('text', ($event.target as HTMLTextAreaElement).value)" />
        </label>
        <label class="field">
          <span class="field-label">{{ t('props.fontFamily') }}</span>
          <select data-testid="prop-fontFamily" :value="el.fontFamily" :disabled="ro" @change="up('fontFamily', ($event.target as HTMLSelectElement).value)">
            <option v-for="f in FONTS" :key="f" :value="f">{{ t(`fonts.${f}`) }}</option>
          </select>
        </label>
        <div class="grid2">
          <NumberField :label="t('props.fontSize')" unit="pt" :value="el.fontSize" testid="prop-fontSize" :error="err('fontSize')" :disabled="ro" @commit="up('fontSize', $event)" />
          <NumberField :label="t('props.lineHeight')" :value="el.lineHeight" testid="prop-lineHeight" :error="err('lineHeight')" :disabled="ro" @commit="up('lineHeight', $event)" />
        </div>
        <ColorField :label="t('props.color')" :value="el.color" testid="prop-color" :error="err('color')" :disabled="ro" @commit="up('color', $event)" />
        <div class="toggles">
          <button type="button" data-testid="prop-bold" :aria-pressed="el.bold" :disabled="ro" :title="t('props.bold')" @click="up('bold', !el.bold)"><b>B</b></button>
          <button type="button" data-testid="prop-italic" :aria-pressed="el.italic" :disabled="ro" :title="t('props.italic')" @click="up('italic', !el.italic)"><i>I</i></button>
          <button type="button" data-testid="prop-underline" :aria-pressed="el.underline" :disabled="ro" :title="t('props.underline')" @click="up('underline', !el.underline)"><u>U</u></button>
        </div>
        <div class="grid2">
          <label class="field">
            <span class="field-label">{{ t('props.align') }}</span>
            <select data-testid="prop-align" :value="el.align" :disabled="ro" @change="up('align', ($event.target as HTMLSelectElement).value)">
              <option v-for="a in ['left', 'center', 'right', 'justify']" :key="a" :value="a">{{ t(`props.align_${a}`) }}</option>
            </select>
          </label>
          <label class="field">
            <span class="field-label">{{ t('props.listStyle') }}</span>
            <select data-testid="prop-listStyle" :value="el.listStyle" :disabled="ro" @change="up('listStyle', ($event.target as HTMLSelectElement).value)">
              <option v-for="l in ['none', 'bullet', 'numbered']" :key="l" :value="l">{{ t(`props.list_${l}`) }}</option>
            </select>
          </label>
        </div>
      </fieldset>

      <!-- Image -->
      <fieldset v-if="el.type === 'image'">
        <legend>{{ t('elements.image') }}</legend>
        <label class="button file-button" :class="{ disabled: ro }">
          {{ t('props.replaceImage') }}
          <input type="file" data-testid="prop-replace-image" accept="image/png,image/jpeg,image/webp,image/gif" :disabled="ro" hidden @change="onImage" />
        </label>
        <label class="field">
          <span class="field-label">{{ t('props.fit') }}</span>
          <select data-testid="prop-fit" :value="el.fit" :disabled="ro" @change="up('fit', ($event.target as HTMLSelectElement).value)">
            <option value="cover">{{ t('props.fit_cover') }}</option>
            <option value="contain">{{ t('props.fit_contain') }}</option>
          </select>
        </label>
        <div class="grid2">
          <NumberField :label="t('props.opacity')" unit="%" :value="pct(el.opacity)" testid="prop-opacity" :error="err('opacity')" :disabled="ro" @commit="up('opacity', $event / 100)" />
          <NumberField :label="t('props.cornerRadius')" unit="mm" :value="el.cornerRadius" testid="prop-cornerRadius" :error="err('cornerRadius')" :disabled="ro" @commit="up('cornerRadius', $event)" />
        </div>
      </fieldset>

      <!-- Shape -->
      <fieldset v-if="el.type === 'shape'">
        <legend>{{ t('props.style') }}</legend>
        <template v-if="el.shape !== 'line'">
          <label class="check">
            <input type="checkbox" data-testid="prop-noFill" :checked="el.fill === null" :disabled="ro" @change="up('fill', ($event.target as HTMLInputElement).checked ? null : '#cccccc')" />
            {{ t('props.noFill') }}
          </label>
          <ColorField v-if="el.fill !== null" :label="t('props.fill')" :value="el.fill" testid="prop-fill" :error="err('fill')" :disabled="ro" @commit="up('fill', $event)" />
        </template>
        <ColorField :label="t('props.stroke')" :value="el.stroke" testid="prop-stroke" :error="err('stroke')" :disabled="ro" @commit="up('stroke', $event)" />
        <div class="grid2">
          <NumberField :label="t('props.strokeWidth')" unit="mm" :value="el.strokeWidth" testid="prop-strokeWidth" :error="err('strokeWidth')" :disabled="ro" @commit="up('strokeWidth', $event)" />
          <NumberField v-if="el.shape === 'rect'" :label="t('props.cornerRadius')" unit="mm" :value="el.cornerRadius" testid="prop-cornerRadius" :error="err('cornerRadius')" :disabled="ro" @commit="up('cornerRadius', $event)" />
          <NumberField :label="t('props.opacity')" unit="%" :value="pct(el.opacity)" testid="prop-opacity" :error="err('opacity')" :disabled="ro" @commit="up('opacity', $event / 100)" />
        </div>
      </fieldset>

      <!-- QR -->
      <fieldset v-if="el.type === 'qr'">
        <legend>{{ t('elements.qr') }}</legend>
        <label class="field" :class="{ invalid: !!err('data') }">
          <span class="field-label">{{ t('props.qrData') }}</span>
          <textarea data-testid="prop-data" rows="3" :value="el.data" :disabled="ro" @change="up('data', ($event.target as HTMLTextAreaElement).value)" />
          <span v-if="err('data')" class="field-error" role="alert" data-testid="prop-data-error">{{ err('data') }}</span>
        </label>
        <label class="field">
          <span class="field-label">{{ t('props.errorCorrection') }}</span>
          <select data-testid="prop-errorCorrection" :value="el.errorCorrection" :disabled="ro" @change="up('errorCorrection', ($event.target as HTMLSelectElement).value)">
            <option v-for="l in ['L', 'M', 'Q', 'H']" :key="l" :value="l">{{ t(`props.ecl_${l}`) }}</option>
          </select>
        </label>
        <ColorField :label="t('props.foreground')" :value="el.foreground" testid="prop-foreground" :error="err('foreground')" :disabled="ro" @commit="up('foreground', $event)" />
        <ColorField :label="t('props.background')" :value="el.background" testid="prop-background" :error="err('background')" :disabled="ro" @commit="up('background', $event)" />
      </fieldset>

      <!-- Table -->
      <fieldset v-if="el.type === 'table'">
        <legend>{{ t('elements.table') }}</legend>
        <div class="table-ops">
          <button type="button" data-testid="table-add-row" :disabled="ro" @click="emit('table-op', 'addRow')">{{ t('props.addRow') }}</button>
          <button type="button" data-testid="table-remove-row" :disabled="ro" @click="emit('table-op', 'removeRow')">{{ t('props.removeRow') }}</button>
          <button type="button" data-testid="table-add-col" :disabled="ro" @click="emit('table-op', 'addCol')">{{ t('props.addCol') }}</button>
          <button type="button" data-testid="table-remove-col" :disabled="ro" @click="emit('table-op', 'removeCol')">{{ t('props.removeCol') }}</button>
        </div>
        <p class="muted" data-testid="table-size">{{ t('props.tableSize', { rows: el.rows.length, cols: el.rows[0]?.length ?? 0 }) }}</p>
        <div class="cells" :style="{ gridTemplateColumns: `repeat(${el.rows[0]?.length ?? 1}, minmax(0, 1fr))` }">
          <template v-for="(row, r) in el.rows" :key="r">
            <input
              v-for="(cell, c) in row"
              :key="`${r}-${c}`"
              :data-testid="`cell-${r}-${c}`"
              :value="cell"
              :disabled="ro"
              :aria-label="t('props.cell', { row: r + 1, col: c + 1 })"
              @change="emit('cell', r, c, ($event.target as HTMLInputElement).value)"
            />
          </template>
        </div>
        <label class="check">
          <input type="checkbox" data-testid="prop-headerRow" :checked="el.headerRow" :disabled="ro" @change="up('headerRow', ($event.target as HTMLInputElement).checked)" />
          {{ t('props.headerRow') }}
        </label>
        <label class="field">
          <span class="field-label">{{ t('props.fontFamily') }}</span>
          <select data-testid="prop-fontFamily" :value="el.fontFamily" :disabled="ro" @change="up('fontFamily', ($event.target as HTMLSelectElement).value)">
            <option v-for="f in FONTS" :key="f" :value="f">{{ t(`fonts.${f}`) }}</option>
          </select>
        </label>
        <NumberField :label="t('props.fontSize')" unit="pt" :value="el.fontSize" testid="prop-fontSize" :error="err('fontSize')" :disabled="ro" @commit="up('fontSize', $event)" />
        <ColorField :label="t('props.color')" :value="el.color" testid="prop-color" :error="err('color')" :disabled="ro" @commit="up('color', $event)" />
        <ColorField :label="t('props.borderColor')" :value="el.borderColor" testid="prop-borderColor" :error="err('borderColor')" :disabled="ro" @commit="up('borderColor', $event)" />
        <ColorField :label="t('props.headerBackground')" :value="el.headerBackground" testid="prop-headerBackground" :error="err('headerBackground')" :disabled="ro" @commit="up('headerBackground', $event)" />
      </fieldset>

      <fieldset>
        <legend>{{ t('props.arrange') }}</legend>
        <div class="table-ops">
          <button type="button" data-testid="cmd-front" :disabled="ro" @click="emit('command', 'front')">{{ t('props.toFront') }}</button>
          <button type="button" data-testid="cmd-forward" :disabled="ro" @click="emit('command', 'forward')">{{ t('props.forward') }}</button>
          <button type="button" data-testid="cmd-backward" :disabled="ro" @click="emit('command', 'backward')">{{ t('props.backward') }}</button>
          <button type="button" data-testid="cmd-back" :disabled="ro" @click="emit('command', 'back')">{{ t('props.toBack') }}</button>
        </div>
        <div class="table-ops">
          <button type="button" data-testid="cmd-duplicate" @click="emit('command', 'duplicate')">{{ t('props.duplicate') }}</button>
          <button type="button" class="danger" data-testid="cmd-delete" :disabled="ro" @click="emit('command', 'delete')">{{ t('common.delete') }}</button>
        </div>
      </fieldset>
    </template>
  </aside>
</template>

<style scoped>
.props {
  overflow-y: auto;
  padding: 12px 14px 40px;
  border-left: 1px solid var(--border);
  background: var(--surface);
}
h2 {
  font-size: 1rem;
  margin: 0 0 8px;
}
fieldset {
  border: none;
  border-top: 1px solid var(--border);
  margin: 10px 0 0;
  padding: 10px 0 0;
}
legend {
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
  padding: 0 4px 0 0;
}
.grid2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0 8px;
}
.toggles,
.table-ops {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin: 6px 0;
}
.toggles button[aria-pressed='true'] {
  background: var(--accent);
  color: #fff;
}
.cells {
  display: grid;
  gap: 2px;
  margin: 6px 0;
}
.cells input {
  min-width: 0;
  font-size: 0.8rem;
  padding: 3px 4px;
}
.warning {
  background: #fff4d6;
  border: 1px solid #e9c46a;
  padding: 6px 8px;
  border-radius: 6px;
  font-size: 0.85rem;
}
</style>
