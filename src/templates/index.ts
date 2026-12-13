import { clonePanels, scalePanels } from '@/domain/factory'
import { newId } from '@/domain/ids'
import { panelSize } from '@/domain/paper'
import {
  SCHEMA_VERSION,
  type CustomTemplate,
  type Locale,
  type Pamphlet,
  type PaperSize,
  type TemplateSummary,
} from '@/domain/types'
import { BUILT_IN_TEMPLATES, type BuiltInTemplate } from './catalogue'

export { BUILT_IN_TEMPLATES }
export type { BuiltInTemplate }

export function findBuiltIn(id: string): BuiltInTemplate | undefined {
  return BUILT_IN_TEMPLATES.find((t) => t.id === id)
}

export function builtInSummary(t: BuiltInTemplate, locale: Locale): TemplateSummary {
  const text = t.text[locale] ?? t.text.en
  return {
    id: t.id,
    name: text.name,
    description: text.description,
    category: t.category,
    foldType: t.foldType,
    orientation: t.orientation,
    pageCount: t.pageCount,
    builtIn: true,
  }
}

export function customSummary(t: CustomTemplate): TemplateSummary {
  return {
    id: t.id,
    name: t.name,
    description: '',
    category: 'custom',
    foldType: t.foldType,
    orientation: t.orientation,
    pageCount: t.panels.length,
    builtIn: false,
  }
}

/** REQ-TPL-02/04, REQ-I18N-04: build a pamphlet from a built-in template. */
export function instantiateBuiltIn(
  t: BuiltInTemplate,
  opts: { name: string; paperSize: PaperSize; locale: Locale },
  now = Date.now(),
): Pamphlet {
  const sizes = Array.from({ length: t.pageCount }, (_, i) => panelSize(opts.paperSize, t.foldType, t.orientation, i))
  const panels = t.build(sizes, t.text[opts.locale] ?? t.text.en, t.palette)
  return {
    schemaVersion: SCHEMA_VERSION,
    id: newId('pamphlet'),
    name: opts.name.trim(),
    paperSize: opts.paperSize,
    foldType: t.foldType,
    orientation: t.orientation,
    panels,
    createdAt: now,
    updatedAt: now,
  }
}

/** REQ-TPL-04/08: build a pamphlet from a custom template, scaling between paper sizes. */
export function instantiateCustom(
  t: CustomTemplate,
  opts: { name: string; paperSize: PaperSize },
  now = Date.now(),
): Pamphlet {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: newId('pamphlet'),
    name: opts.name.trim(),
    paperSize: opts.paperSize,
    foldType: t.foldType,
    orientation: t.orientation,
    panels: scalePanels(clonePanels(t.panels), t.paperSize, opts.paperSize),
    createdAt: now,
    updatedAt: now,
  }
}

/** REQ-TPL-05 */
export function templateFromPamphlet(p: Pamphlet, name: string, now = Date.now()): CustomTemplate {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: newId('tpl'),
    name: name.trim(),
    category: 'custom',
    paperSize: p.paperSize,
    foldType: p.foldType,
    orientation: p.orientation,
    panels: clonePanels(p.panels),
    createdAt: now,
  }
}
