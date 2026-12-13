/**
 * WebMCP browser API access (REQ-MCP-01). Only feature detection and registration live here.
 * The tools themselves are defined in `stores/webmcp.ts`.
 *
 * Spec: https://webmachinelearning.github.io/webmcp/ : `document.modelContext.registerTool(tool, { signal })`.
 * Early Chrome previews exposed `navigator.modelContext`, and `registerTool` returned `{ unregister() }`.
 */

export interface ToolAnnotations {
  readOnlyHint?: boolean
  consequentialHint?: boolean
  untrustedContentHint?: boolean
}

export interface ModelContextTool {
  name: string
  title?: string
  description: string
  inputSchema: Record<string, unknown>
  annotations?: ToolAnnotations
  execute: (input: Record<string, unknown>, options?: { signal?: AbortSignal }) => Promise<unknown>
}

export interface ModelContextLike {
  registerTool: (tool: ModelContextTool, options?: { signal?: AbortSignal }) => unknown
}

export interface Registration {
  /** Names of the tools the browser accepted. */
  registered: string[]
  /** Unregister every tool. Safe to call more than once. */
  unregister: () => void
}

const hasRegister = (v: unknown): v is ModelContextLike =>
  !!v && typeof (v as { registerTool?: unknown }).registerTool === 'function'

/** The browser's model context, or null when WebMCP is not available. */
export function getModelContext(): ModelContextLike | null {
  const doc = typeof document !== 'undefined' ? (document as unknown as { modelContext?: unknown }).modelContext : undefined
  if (hasRegister(doc)) return doc
  const nav = typeof navigator !== 'undefined' ? (navigator as unknown as { modelContext?: unknown }).modelContext : undefined
  return hasRegister(nav) ? nav : null
}

/** Register tools. A tool the browser refuses is skipped; it never throws. */
export async function registerTools(ctx: ModelContextLike, tools: ModelContextTool[]): Promise<Registration> {
  const controller = new AbortController()
  const handles: Array<{ unregister?: () => void }> = []
  const registered: string[] = []
  for (const tool of tools) {
    try {
      const r = await ctx.registerTool(tool, { signal: controller.signal })
      if (r && typeof (r as { unregister?: unknown }).unregister === 'function') handles.push(r as { unregister: () => void })
      registered.push(tool.name)
    } catch (err) {
      console.warn(`WebMCP: could not register tool "${tool.name}"`, err)
    }
  }
  let done = false
  return {
    registered,
    unregister() {
      if (done) return
      done = true
      controller.abort()
      for (const h of handles) {
        try {
          h.unregister?.()
        } catch {
          /* already gone */
        }
      }
    },
  }
}
