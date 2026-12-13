import { clonePamphlet, clonePanels } from './factory'
import { newId } from './ids'
import { isFoldType, isOrientation, isPaperSize, panelCount } from './paper'
import { SCHEMA_VERSION, type CustomTemplate, type Pamphlet, type Panel } from './types'
import { validateColor, validateName, validatePageCount } from './validation'

export const PAMPHLET_FILE_KIND = 'pamphlet-builder/pamphlet'
export const TEMPLATE_FILE_KIND = 'pamphlet-builder/template'

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string }

const ELEMENT_TYPES = ['text', 'image', 'shape', 'qr', 'table']
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v)

function validPanels(panels: unknown): panels is Panel[] {
  if (!Array.isArray(panels) || panels.length === 0) return false
  return panels.every(
    (p) =>
      isObj(p) &&
      validateColor(p.background).valid &&
      Array.isArray(p.elements) &&
      p.elements.every(
        (e) =>
          isObj(e) &&
          ELEMENT_TYPES.includes(e.type as string) &&
          ['x', 'y', 'width', 'height', 'rotation'].every((k) => isNum(e[k])) &&
          (e.width as number) > 0 &&
          (e.height as number) > 0,
      ),
  )
}

function validLayout(o: Record<string, unknown>): boolean {
  if (!isPaperSize(o.paperSize) || !isFoldType(o.foldType) || !isOrientation(o.orientation)) return false
  if (!validPanels(o.panels)) return false
  const n = (o.panels as Panel[]).length
  if (o.foldType === 'booklet') return validatePageCount(n).valid
  return n === panelCount(o.foldType)
}

function parseEnvelope(text: string, kind: string, key: string): ParseResult<Record<string, unknown>> {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, error: 'import.errors.invalidJson' }
  }
  if (!isObj(data) || data.kind !== kind) return { ok: false, error: 'import.errors.wrongKind' }
  if (!isNum(data.schemaVersion)) return { ok: false, error: 'import.errors.invalidContent' }
  if ((data.schemaVersion as number) > SCHEMA_VERSION) return { ok: false, error: 'import.errors.newerVersion' }
  const body = data[key]
  if (!isObj(body)) return { ok: false, error: 'import.errors.invalidContent' }
  return { ok: true, value: body }
}

export function serializePamphlet(p: Pamphlet): string {
  return JSON.stringify({ kind: PAMPHLET_FILE_KIND, schemaVersion: SCHEMA_VERSION, pamphlet: p }, null, 2)
}

/** REQ-LIB-09: parse and validate an imported pamphlet file; the result has fresh ids. */
export function parsePamphletFile(text: string, now = Date.now()): ParseResult<Pamphlet> {
  const env = parseEnvelope(text, PAMPHLET_FILE_KIND, 'pamphlet')
  if (!env.ok) return env
  const p = env.value
  if (!validateName(p.name).valid || !validLayout(p)) return { ok: false, error: 'import.errors.invalidContent' }
  const pamphlet = clonePamphlet(
    { ...(p as unknown as Pamphlet), schemaVersion: SCHEMA_VERSION, name: (p.name as string).trim() },
    {},
    now,
  )
  return { ok: true, value: pamphlet }
}

export function serializeTemplate(t: CustomTemplate): string {
  return JSON.stringify({ kind: TEMPLATE_FILE_KIND, schemaVersion: SCHEMA_VERSION, template: t }, null, 2)
}

/** REQ-TPL-07 */
export function parseTemplateFile(text: string, now = Date.now()): ParseResult<CustomTemplate> {
  const env = parseEnvelope(text, TEMPLATE_FILE_KIND, 'template')
  if (!env.ok) return env
  const t = env.value
  if (!validateName(t.name).valid || !validLayout(t)) return { ok: false, error: 'import.errors.invalidContent' }
  return {
    ok: true,
    value: {
      schemaVersion: SCHEMA_VERSION,
      id: newId('tpl'),
      name: (t.name as string).trim(),
      category: 'custom',
      paperSize: t.paperSize as CustomTemplate['paperSize'],
      foldType: t.foldType as CustomTemplate['foldType'],
      orientation: t.orientation as CustomTemplate['orientation'],
      panels: clonePanels(t.panels as Panel[]),
      createdAt: now,
    },
  }
}
