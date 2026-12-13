<script setup lang="ts">
import { computed } from 'vue'
import type { PamphletElement } from '@/domain/types'
import { qrMatrix } from '@/domain/qr'
import { FONT_STACKS } from './fonts'

/** Renders one element's content inside its (already positioned) box. Pure presentation. */
const props = defineProps<{ element: PamphletElement }>()

const el = computed(() => props.element)

const textStyle = computed(() => {
  const e = el.value
  if (e.type !== 'text' && e.type !== 'table') return {}
  return {
    fontFamily: FONT_STACKS[e.fontFamily],
    fontSize: `${e.fontSize}pt`,
    color: e.color,
    ...(e.type === 'text'
      ? {
          fontWeight: e.bold ? '700' : '400',
          fontStyle: e.italic ? 'italic' : 'normal',
          textDecoration: e.underline ? 'underline' : 'none',
          textAlign: e.align,
          lineHeight: String(e.lineHeight),
          fontStretch: e.fontFamily === 'condensed' ? 'condensed' : 'normal',
        }
      : {}),
  }
})

const lines = computed(() => (el.value.type === 'text' ? el.value.text.split('\n') : []))
const qr = computed(() => (el.value.type === 'qr' ? qrMatrix(el.value.data, el.value.errorCorrection) : null))
</script>

<template>
  <div v-if="el.type === 'text'" class="ev-text" :style="textStyle">
    <ul v-if="el.listStyle === 'bullet'" class="ev-list"><li v-for="(l, i) in lines" :key="i">{{ l }}</li></ul>
    <ol v-else-if="el.listStyle === 'numbered'" class="ev-list"><li v-for="(l, i) in lines" :key="i">{{ l }}</li></ol>
    <template v-else>{{ el.text }}</template>
  </div>

  <img
    v-else-if="el.type === 'image'"
    class="ev-image"
    :src="el.src"
    alt=""
    draggable="false"
    :style="{ objectFit: el.fit, opacity: el.opacity, borderRadius: `${el.cornerRadius}mm` }"
  />

  <svg
    v-else-if="el.type === 'shape'"
    class="ev-svg"
    :viewBox="`0 0 ${el.width} ${el.height}`"
    preserveAspectRatio="none"
    :style="{ opacity: el.opacity }"
  >
    <rect
      v-if="el.shape === 'rect'"
      :x="el.strokeWidth / 2"
      :y="el.strokeWidth / 2"
      :width="Math.max(0, el.width - el.strokeWidth)"
      :height="Math.max(0, el.height - el.strokeWidth)"
      :rx="el.cornerRadius"
      :fill="el.fill ?? 'none'"
      :stroke="el.strokeWidth > 0 ? el.stroke : 'none'"
      :stroke-width="el.strokeWidth"
    />
    <ellipse
      v-else-if="el.shape === 'ellipse'"
      :cx="el.width / 2"
      :cy="el.height / 2"
      :rx="Math.max(0, (el.width - el.strokeWidth) / 2)"
      :ry="Math.max(0, (el.height - el.strokeWidth) / 2)"
      :fill="el.fill ?? 'none'"
      :stroke="el.strokeWidth > 0 ? el.stroke : 'none'"
      :stroke-width="el.strokeWidth"
    />
    <line
      v-else
      x1="0"
      :y1="el.height / 2"
      :x2="el.width"
      :y2="el.height / 2"
      :stroke="el.stroke"
      :stroke-width="Math.max(el.strokeWidth, 0.1)"
    />
  </svg>

  <svg
    v-else-if="el.type === 'qr' && qr"
    class="ev-svg"
    :viewBox="`-1 -1 ${qr.size + 2} ${qr.size + 2}`"
    shape-rendering="crispEdges"
  >
    <rect x="-1" y="-1" :width="qr.size + 2" :height="qr.size + 2" :fill="el.background" />
    <path :d="qr.path" :fill="el.foreground" />
  </svg>

  <table v-else-if="el.type === 'table'" class="ev-table" :style="textStyle">
    <tbody>
      <tr v-for="(row, r) in el.rows" :key="r">
        <component
          :is="el.headerRow && r === 0 ? 'th' : 'td'"
          v-for="(cell, c) in row"
          :key="c"
          :style="{
            borderColor: el.borderColor,
            background: el.headerRow && r === 0 ? el.headerBackground : 'transparent',
          }"
          >{{ cell }}</component
        >
      </tr>
    </tbody>
  </table>
</template>

<style scoped>
.ev-text {
  width: 100%;
  height: 100%;
  overflow: hidden;
  white-space: pre-wrap;
  overflow-wrap: break-word;
}
.ev-list {
  margin: 0;
  padding-left: 1.3em;
}
.ev-image {
  display: block;
  width: 100%;
  height: 100%;
}
.ev-svg {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}
.ev-table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
}
.ev-table th,
.ev-table td {
  border: 0.2mm solid;
  padding: 0.8mm 1.2mm;
  text-align: left;
  vertical-align: top;
  overflow: hidden;
  overflow-wrap: break-word;
}
.ev-table th {
  font-weight: 700;
}
</style>
