<script setup lang="ts">
import { ref, watch } from 'vue'

/** Colour picker + hex text input. Commits the hex string as typed (validated by the store). */
const props = defineProps<{ label: string; value: string; testid: string; error?: string | null; disabled?: boolean }>()
const emit = defineEmits<{ commit: [value: string] }>()

const text = ref(props.value)
watch(
  () => props.value,
  (v) => (text.value = v),
)
function commit() {
  if (text.value.trim() !== props.value) emit('commit', text.value.trim())
}
</script>

<template>
  <label class="field" :class="{ invalid: !!error }">
    <span class="field-label">{{ label }}</span>
    <span class="color-row">
      <input
        type="color"
        :value="/^#[0-9a-fA-F]{6}$/.test(value) ? value : '#000000'"
        :disabled="disabled"
        :aria-label="label"
        @change="emit('commit', ($event.target as HTMLInputElement).value)"
      />
      <input
        v-model="text"
        :data-testid="testid"
        type="text"
        maxlength="9"
        :disabled="disabled"
        :aria-invalid="!!error"
        @keydown.enter.prevent="commit"
        @blur="commit"
      />
    </span>
    <span v-if="error" class="field-error" role="alert" :data-testid="`${testid}-error`">{{ error }}</span>
  </label>
</template>
