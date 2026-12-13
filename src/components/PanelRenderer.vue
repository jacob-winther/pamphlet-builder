<script setup lang="ts">
import type { Panel, Size } from '@/domain/types'
import ElementView from './ElementView.vue'

/**
 * Renders a panel at true size using CSS millimetres. Used by the editor canvas, the thumbnails
 * and the PDF rasterizer, which keeps the export identical to the screen.
 */
defineProps<{ panel: Panel; size: Size; interactive?: boolean }>()
const emit = defineEmits<{
  'element-pointerdown': [event: PointerEvent, id: string]
  'background-pointerdown': [event: PointerEvent]
}>()
</script>

<template>
  <div
    class="panel-renderer"
    data-testid="panel-renderer"
    :style="{ width: `${size.width}mm`, height: `${size.height}mm`, background: panel.background }"
    @pointerdown.self="interactive && emit('background-pointerdown', $event)"
  >
    <div
      v-for="el in panel.elements"
      :key="el.id"
      class="pr-element"
      data-testid="element"
      :data-element-id="el.id"
      :data-element-type="el.type === 'shape' ? el.shape : el.type"
      :style="{
        left: `${el.x}mm`,
        top: `${el.y}mm`,
        width: `${el.width}mm`,
        height: `${el.height}mm`,
        transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
        cursor: interactive ? (el.locked ? 'default' : 'move') : undefined,
      }"
      @pointerdown="interactive && emit('element-pointerdown', $event, el.id)"
    >
      <ElementView :element="el" />
    </div>
  </div>
</template>

<style scoped>
.panel-renderer {
  position: relative;
  overflow: hidden;
  box-sizing: border-box;
}
.pr-element {
  position: absolute;
  box-sizing: border-box;
  transform-origin: center center;
  user-select: none;
}
</style>
