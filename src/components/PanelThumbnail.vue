<script setup lang="ts">
import { computed } from 'vue'
import type { Panel, Size } from '@/domain/types'
import PanelRenderer from './PanelRenderer.vue'
import { PX_PER_MM } from './fonts'

/** Scaled, non-interactive preview of a panel that fits `maxWidth` × `maxHeight` pixels. */
const props = withDefaults(defineProps<{ panel: Panel; size: Size; maxWidth?: number; maxHeight?: number }>(), {
  maxWidth: 120,
  maxHeight: 160,
})
const scale = computed(() =>
  Math.min(props.maxWidth / (props.size.width * PX_PER_MM), props.maxHeight / (props.size.height * PX_PER_MM)),
)
</script>

<template>
  <div
    class="thumb"
    :style="{ width: `${size.width * PX_PER_MM * scale}px`, height: `${size.height * PX_PER_MM * scale}px` }"
  >
    <div class="thumb-inner" :style="{ transform: `scale(${scale})` }">
      <PanelRenderer :panel="panel" :size="size" />
    </div>
  </div>
</template>

<style scoped>
.thumb {
  overflow: hidden;
  box-shadow: 0 1px 3px rgb(0 0 0 / 0.25);
  background: #fff;
  flex-shrink: 0;
}
.thumb-inner {
  transform-origin: 0 0;
  pointer-events: none;
}
</style>
