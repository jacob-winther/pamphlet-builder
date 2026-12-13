<script setup lang="ts">
import { useI18n } from 'vue-i18n'
/** Generic single-text-field dialog (e.g. "Save as template"). */
defineProps<{ title: string; label: string; value: string; error: string | null; testid: string }>()
const emit = defineEmits<{ input: [value: string]; submit: []; cancel: [] }>()
const { t } = useI18n()
</script>

<template>
  <div class="backdrop" @click.self="emit('cancel')">
    <form class="dialog" role="dialog" aria-modal="true" :data-testid="testid" @submit.prevent="emit('submit')">
      <h2>{{ title }}</h2>
      <label class="field" :class="{ invalid: !!error }">
        <span class="field-label">{{ label }}</span>
        <input
          :value="value"
          :data-testid="`${testid}-input`"
          autofocus
          @input="emit('input', ($event.target as HTMLInputElement).value)"
        />
        <span v-if="error" class="field-error" role="alert" :data-testid="`${testid}-error`">{{ error }}</span>
      </label>
      <footer class="dialog-foot">
        <button type="button" class="ghost" @click="emit('cancel')">{{ t('common.cancel') }}</button>
        <button type="submit" class="primary" :data-testid="`${testid}-submit`">{{ t('common.save') }}</button>
      </footer>
    </form>
  </div>
</template>
