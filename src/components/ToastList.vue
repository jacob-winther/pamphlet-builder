<script setup lang="ts">
import { useI18n } from 'vue-i18n'
defineProps<{ items: Array<{ id: number; kind: string; key: string; params?: Record<string, string | number> }> }>()
const emit = defineEmits<{ dismiss: [id: number] }>()
const { t } = useI18n()
</script>

<template>
  <div class="toasts" aria-live="polite">
    <div v-for="n in items" :key="n.id" class="toast" :class="n.kind" role="status" data-testid="toast" :data-kind="n.kind">
      <span>{{ t(n.key, n.params ?? {}) }}</span>
      <button type="button" class="ghost" :aria-label="t('common.close')" @click="emit('dismiss', n.id)">✕</button>
    </div>
  </div>
</template>

<style scoped>
.toasts {
  position: fixed;
  right: 16px;
  bottom: 16px;
  display: grid;
  gap: 8px;
  z-index: 1000;
  max-width: 420px;
}
.toast {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-radius: 8px;
  background: #24302c;
  color: #fff;
  box-shadow: 0 4px 14px rgb(0 0 0 / 0.25);
}
.toast.error {
  background: #9b2335;
}
.toast.success {
  background: #2f5d50;
}
.toast button {
  color: inherit;
}
</style>
