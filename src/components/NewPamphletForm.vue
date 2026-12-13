<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { FoldType, Orientation, PaperSize, TemplateSummary } from '@/domain/types'

export interface DraftView {
  name: string
  paperSize: PaperSize
  foldType: FoldType
  orientation: Orientation
  pageCount: number
  templateId: string | null
}

defineProps<{
  draft: DraftView
  nameError: string | null
  pageCountError: string | null
  templates: TemplateSummary[]
  folds: readonly FoldType[]
  papers: readonly PaperSize[]
}>()
const emit = defineEmits<{ update: [patch: Partial<DraftView>]; submit: []; cancel: [] }>()
const { t } = useI18n()
</script>

<template>
  <form class="new-form" data-testid="new-pamphlet-form" novalidate @submit.prevent="emit('submit')">
    <label class="field" :class="{ invalid: !!nameError }">
      <span class="field-label">{{ t('newPamphlet.name') }}</span>
      <input
        :value="draft.name"
        data-testid="new-name"
        :placeholder="t('newPamphlet.namePlaceholder')"
        :aria-invalid="!!nameError"
        @input="emit('update', { name: ($event.target as HTMLInputElement).value })"
      />
      <span v-if="nameError" class="field-error" role="alert" data-testid="new-name-error">{{ nameError }}</span>
    </label>

    <fieldset>
      <legend>{{ t('newPamphlet.start') }}</legend>
      <label class="field">
        <span class="field-label">{{ t('newPamphlet.template') }}</span>
        <select
          data-testid="new-template"
          :value="draft.templateId ?? ''"
          @change="emit('update', { templateId: ($event.target as HTMLSelectElement).value || null })"
        >
          <option value="">{{ t('newPamphlet.blank') }}</option>
          <option v-for="tpl in templates" :key="tpl.id" :value="tpl.id">
            {{ tpl.name }} — {{ t(`fold.${tpl.foldType}`) }}
          </option>
        </select>
      </label>
      <p v-if="draft.templateId" class="muted" data-testid="template-fixed-note">{{ t('newPamphlet.templateFixed') }}</p>
    </fieldset>

    <fieldset>
      <legend>{{ t('newPamphlet.paperSize') }}</legend>
      <label v-for="p in papers" :key="p" class="radio">
        <input type="radio" name="paper" :value="p" :data-testid="`paper-${p}`" :checked="draft.paperSize === p" @change="emit('update', { paperSize: p })" />
        {{ p }}
      </label>
    </fieldset>

    <fieldset :disabled="!!draft.templateId">
      <legend>{{ t('newPamphlet.foldType') }}</legend>
      <div class="folds">
        <label v-for="f in folds" :key="f" class="fold" :class="{ selected: draft.foldType === f }">
          <input type="radio" name="fold" :value="f" :data-testid="`fold-${f}`" :checked="draft.foldType === f" @change="emit('update', { foldType: f })" />
          <span class="fold-icon" :class="`fi-${f}`" aria-hidden="true"><i v-for="n in { flat: 1, half: 2, 'trifold-letter': 3, 'trifold-z': 3, booklet: 2, 'two-up': 2 }[f]" :key="n" /></span>
          <span>
            <b>{{ t(`fold.${f}`) }}</b><br />
            <small class="muted">{{ t(`foldHelp.${f}`) }}</small>
          </span>
        </label>
      </div>
    </fieldset>

    <fieldset v-if="draft.foldType === 'flat'" :disabled="!!draft.templateId">
      <legend>{{ t('newPamphlet.orientation') }}</legend>
      <label v-for="o in ['portrait', 'landscape'] as const" :key="o" class="radio">
        <input type="radio" name="orientation" :data-testid="`orientation-${o}`" :checked="draft.orientation === o" @change="emit('update', { orientation: o })" />
        {{ t(`orientation.${o}`) }}
      </label>
    </fieldset>

    <label v-if="draft.foldType === 'booklet'" class="field" :class="{ invalid: !!pageCountError }">
      <span class="field-label">{{ t('newPamphlet.pageCount') }}</span>
      <input
        type="number"
        data-testid="new-page-count"
        :value="draft.pageCount"
        :disabled="!!draft.templateId"
        min="8"
        max="64"
        step="4"
        @input="emit('update', { pageCount: ($event.target as HTMLInputElement).value === '' ? NaN : Number(($event.target as HTMLInputElement).value) })"
      />
      <small class="muted">{{ t('newPamphlet.pageCountHelp') }}</small>
      <span v-if="pageCountError" class="field-error" role="alert" data-testid="new-page-count-error">{{ pageCountError }}</span>
    </label>

    <footer class="dialog-foot">
      <button type="button" class="ghost" @click="emit('cancel')">{{ t('common.cancel') }}</button>
      <button type="submit" class="primary" data-testid="create-pamphlet">{{ t('newPamphlet.create') }}</button>
    </footer>
  </form>
</template>

<style scoped>
.new-form {
  display: grid;
  gap: 14px;
  max-width: 760px;
}
fieldset {
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 10px 14px;
  margin: 0;
}
.radio {
  display: inline-flex;
  gap: 6px;
  margin-right: 18px;
  align-items: center;
}
.folds {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 8px;
}
.fold {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 8px;
  border: 2px solid var(--border);
  border-radius: 8px;
  cursor: pointer;
}
.fold.selected {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.fold input {
  position: absolute;
  opacity: 0;
}
.fold-icon {
  display: flex;
  gap: 1px;
  height: 34px;
}
.fold-icon i {
  width: 12px;
  background: var(--accent);
  opacity: 0.8;
}
.fi-flat i {
  width: 26px;
}
.fi-two-up {
  gap: 4px;
}
.fi-two-up i {
  width: 13px;
}
.fi-booklet i {
  width: 14px;
  box-shadow: 2px 2px 0 #9bb;
}
</style>
