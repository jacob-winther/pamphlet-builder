<script setup lang="ts">
import { useI18n } from 'vue-i18n'
defineProps<{ message: string; danger?: boolean }>()
const emit = defineEmits<{ answer: [ok: boolean] }>()
const { t } = useI18n()
</script>

<template>
  <div class="backdrop" @click.self="emit('answer', false)" @keydown.esc="emit('answer', false)">
    <div class="dialog" role="alertdialog" aria-modal="true" data-testid="confirm-dialog">
      <p>{{ message }}</p>
      <footer class="dialog-foot">
        <button type="button" class="ghost" data-testid="confirm-cancel" @click="emit('answer', false)">{{ t('common.cancel') }}</button>
        <button type="button" :class="danger ? 'danger' : 'primary'" data-testid="confirm-ok" autofocus @click="emit('answer', true)">
          {{ t('common.confirm') }}
        </button>
      </footer>
    </div>
  </div>
</template>
