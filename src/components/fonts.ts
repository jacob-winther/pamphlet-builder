import type { FontFamily } from '@/domain/types'

/** Web-safe font stacks (assumption A2). */
export const FONT_STACKS: Record<FontFamily, string> = {
  sans: "'Helvetica Neue', Helvetica, Arial, sans-serif",
  serif: "Georgia, 'Times New Roman', Times, serif",
  mono: "'Courier New', Courier, monospace",
  rounded: "ui-rounded, 'Arial Rounded MT Bold', 'Trebuchet MS', Verdana, sans-serif",
  condensed: "'Arial Narrow', 'Helvetica Neue Condensed', 'Roboto Condensed', Arial, sans-serif",
  display: "Impact, Haettenschweiler, 'Arial Black', sans-serif",
}

/** CSS pixels per millimetre. */
export const PX_PER_MM = 96 / 25.4
