<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Handle } from '@/domain/geometry'
import type { Panel, Size } from '@/domain/types'
import PanelRenderer from './PanelRenderer.vue'
import { PX_PER_MM } from './fonts'

/**
 * Interactive canvas. It translates pointer input into intent events (in mm). It never changes
 * the document itself (REQ-ARC-02).
 */
const props = defineProps<{
  panel: Panel
  size: Size
  zoom: number | 'fit'
  selectedId: string | null
  showGrid: boolean
  showSafeArea: boolean
  safeMargin: number
}>()

const emit = defineEmits<{
  select: [id: string | null]
  'gesture-start': [id: string]
  drag: [id: string, dx: number, dy: number]
  resize: [id: string, handle: Handle, dx: number, dy: number, keepAspect: boolean]
  rotate: [id: string, angle: number, snap: boolean]
  'gesture-end': []
  'effective-zoom': [zoom: number]
}>()

const viewport = ref<HTMLElement | null>(null)
const viewportSize = ref({ width: 800, height: 600 })
let observer: ResizeObserver | null = null

onMounted(() => {
  if (!viewport.value) return
  const update = () => {
    viewportSize.value = { width: viewport.value!.clientWidth, height: viewport.value!.clientHeight }
  }
  update()
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(update)
    observer.observe(viewport.value)
  }
})
onBeforeUnmount(() => {
  observer?.disconnect()
  stopTracking()
})

const scale = computed(() => {
  if (props.zoom !== 'fit') return props.zoom
  const pad = 48
  const s = Math.min(
    (viewportSize.value.width - pad) / (props.size.width * PX_PER_MM),
    (viewportSize.value.height - pad) / (props.size.height * PX_PER_MM),
  )
  return Math.max(0.1, Math.round(s * 100) / 100)
})
watch(scale, (s) => emit('effective-zoom', s), { immediate: true })

const selected = computed(() => props.panel.elements.find((e) => e.id === props.selectedId) ?? null)
const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']

/* ---------- pointer tracking ---------- */
type Mode = { kind: 'move' } | { kind: 'resize'; handle: Handle } | { kind: 'rotate'; cx: number; cy: number }
let tracking: { id: string; mode: Mode; startX: number; startY: number; started: boolean } | null = null

function startTracking(e: PointerEvent, id: string, mode: Mode) {
  if (e.button !== 0) return
  e.preventDefault()
  e.stopPropagation()
  tracking = { id, mode, startX: e.clientX, startY: e.clientY, started: false }
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onUp)
}

function stopTracking() {
  window.removeEventListener('pointermove', onMove)
  window.removeEventListener('pointerup', onUp)
  window.removeEventListener('pointercancel', onUp)
}

function onMove(e: PointerEvent) {
  if (!tracking) return
  const pxDx = e.clientX - tracking.startX
  const pxDy = e.clientY - tracking.startY
  if (!tracking.started) {
    if (Math.hypot(pxDx, pxDy) < 3) return
    tracking.started = true
    emit('gesture-start', tracking.id)
  }
  const k = scale.value * PX_PER_MM
  const m = tracking.mode
  if (m.kind === 'move') emit('drag', tracking.id, pxDx / k, pxDy / k)
  else if (m.kind === 'resize') emit('resize', tracking.id, m.handle, pxDx / k, pxDy / k, e.shiftKey)
  else {
    const angle = (Math.atan2(e.clientY - m.cy, e.clientX - m.cx) * 180) / Math.PI + 90
    emit('rotate', tracking.id, angle, e.shiftKey)
  }
}

function onUp() {
  if (tracking?.started) emit('gesture-end')
  tracking = null
  stopTracking()
}

function releaseFocus() {
  // pointerdown is prevented during gestures, so move focus out of any edited field manually;
  // otherwise keyboard shortcuts would keep going to that field.
  const active = document.activeElement as HTMLElement | null
  if (active && active !== document.body) active.blur()
}

function onElementDown(e: PointerEvent, id: string) {
  releaseFocus()
  emit('select', id)
  const el = props.panel.elements.find((x) => x.id === id)
  if (el && !el.locked) startTracking(e, id, { kind: 'move' })
}

function onHandleDown(e: PointerEvent, handle: Handle) {
  releaseFocus()
  if (selected.value && !selected.value.locked) startTracking(e, selected.value.id, { kind: 'resize', handle })
}

function onRotateDown(e: PointerEvent) {
  const el = selected.value
  if (!el || el.locked) return
  const frame = (e.currentTarget as HTMLElement).parentElement!
  const r = frame.getBoundingClientRect()
  startTracking(e, el.id, { kind: 'rotate', cx: r.left + r.width / 2, cy: r.top + r.height / 2 })
}
</script>

<template>
  <div ref="viewport" class="viewport" data-testid="canvas" @pointerdown.self="emit('select', null)">
    <div
      class="stage"
      :style="{ width: `${size.width * PX_PER_MM * scale}px`, height: `${size.height * PX_PER_MM * scale}px` }"
    >
      <div class="scaled" :style="{ transform: `scale(${scale})` }">
        <PanelRenderer
          :panel="panel"
          :size="size"
          interactive
          @element-pointerdown="onElementDown"
          @background-pointerdown="emit('select', null)"
        />
        <div
          v-if="showGrid"
          class="overlay grid"
          data-testid="grid-overlay"
          :style="{ width: `${size.width}mm`, height: `${size.height}mm` }"
        />
        <div
          v-if="showSafeArea"
          class="overlay safe-area"
          data-testid="safe-area"
          :style="{
            left: `${safeMargin}mm`,
            top: `${safeMargin}mm`,
            width: `${size.width - 2 * safeMargin}mm`,
            height: `${size.height - 2 * safeMargin}mm`,
          }"
        />
        <div
          v-if="selected"
          class="frame"
          :class="{ locked: selected.locked }"
          data-testid="selection-frame"
          :style="{
            left: `${selected.x}mm`,
            top: `${selected.y}mm`,
            width: `${selected.width}mm`,
            height: `${selected.height}mm`,
            transform: selected.rotation ? `rotate(${selected.rotation}deg)` : undefined,
            '--hs': `${10 / scale}px`,
            '--bw': `${1.5 / scale}px`,
          }"
          @pointerdown="onElementDown($event, selected.id)"
        >
          <template v-if="!selected.locked">
            <span
              v-for="h in HANDLES"
              :key="h"
              class="handle"
              :class="`h-${h}`"
              :data-testid="`handle-${h}`"
              @pointerdown="onHandleDown($event, h)"
            />
            <span class="rotate" data-testid="handle-rotate" @pointerdown="onRotateDown" />
          </template>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.viewport {
  position: relative;
  overflow: auto;
  display: grid;
  place-items: center;
  background: var(--canvas-bg, #d9dedc);
  min-height: 0;
  min-width: 0;
  padding: 24px;
}
.stage {
  position: relative;
  box-shadow: 0 4px 18px rgb(0 0 0 / 0.25);
  flex-shrink: 0;
}
.scaled {
  position: absolute;
  inset: 0 auto auto 0;
  transform-origin: 0 0;
}
.overlay {
  position: absolute;
  pointer-events: none;
}
.grid {
  left: 0;
  top: 0;
  background-image:
    linear-gradient(to right, rgb(0 120 255 / 0.18) 0.2mm, transparent 0.2mm),
    linear-gradient(to bottom, rgb(0 120 255 / 0.18) 0.2mm, transparent 0.2mm);
  background-size: 5mm 5mm;
}
.safe-area {
  outline: 0.3mm dashed rgb(220 50 90 / 0.7);
}
.frame {
  position: absolute;
  box-sizing: border-box;
  outline: var(--bw) solid #1a73e8;
  transform-origin: center center;
  cursor: move;
}
.frame.locked {
  outline-style: dashed;
  outline-color: #999;
  cursor: default;
}
.handle,
.rotate {
  position: absolute;
  width: var(--hs);
  height: var(--hs);
  background: #fff;
  border: var(--bw) solid #1a73e8;
  box-sizing: border-box;
  transform: translate(-50%, -50%);
}
.h-nw { left: 0; top: 0; cursor: nwse-resize; }
.h-n { left: 50%; top: 0; cursor: ns-resize; }
.h-ne { left: 100%; top: 0; cursor: nesw-resize; }
.h-e { left: 100%; top: 50%; cursor: ew-resize; }
.h-se { left: 100%; top: 100%; cursor: nwse-resize; }
.h-s { left: 50%; top: 100%; cursor: ns-resize; }
.h-sw { left: 0; top: 100%; cursor: nesw-resize; }
.h-w { left: 0; top: 50%; cursor: ew-resize; }
.rotate {
  left: 50%;
  top: calc(var(--hs) * -2.5);
  border-radius: 50%;
  cursor: grab;
}
</style>
