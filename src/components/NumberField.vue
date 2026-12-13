<script setup lang="ts">
import { ref, watch } from 'vue'

/** Numeric input that commits on Enter/blur. Empty or non-numeric input commits NaN. */
const props = defineProps<{
  label: string
  value: number
  testid: string
  unit?: string
  step?: number
  error?: string | null
  disabled?: boolean
}>()
const emit = defineEmits<{ commit: [value: number] }>()

const fmt = (v: number) => String(Math.round(v * 100) / 100)
const text = ref(fmt(props.value))
watch(
  () => props.value,
  (v) => (text.value = fmt(v)),
)

function commit() {
  const raw = text.value.trim().replace(',', '.')
  const n = raw === '' ? NaN : Number(raw)
  if (n === props.value) return
  emit('commit', n)
}
</script>

<template>
  <label class="field" :class="{ invalid: !!error }">
    <span class="field-label">{{ label }}<small v-if="unit"> ({{ unit }})</small></span>
    <input
      v-model="text"
      :data-testid="testid"
      type="text"
      inputmode="decimal"
      :step="step"
      :disabled="disabled"
      :aria-invalid="!!error"
      @keydown.enter.prevent="commit"
      @blur="commit"
    />
    <span v-if="error" class="field-error" role="alert" :data-testid="`${testid}-error`">{{ error }}</span>
  </label>
</template>
