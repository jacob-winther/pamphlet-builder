import { defineStore } from 'pinia'
import { getModelContext, registerTools, type ModelContextTool, type Registration } from '@/services/modelContext'
import { TOOL_SPECS, ToolError, type Navigate, type ToolArgs, type ToolContext, type ToolResult, type ToolSpec } from './webmcpTools'

let registration: Registration | null = null
let starting: Promise<void> | null = null
const ctx: ToolContext = { navigate: null }

/** Plain JSON copy: strips Vue proxies so the browser can serialise results. */
const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

/** Older previews passed JSON strings as input. */
function normaliseArgs(input: unknown): ToolArgs {
  if (typeof input === 'string') {
    try {
      input = JSON.parse(input)
    } catch {
      return {}
    }
  }
  return input && typeof input === 'object' && !Array.isArray(input) ? (input as ToolArgs) : {}
}

/** Run a tool and turn every outcome into a JSON result (REQ-MCP-03/04/09). */
export async function runTool(spec: ToolSpec, input: unknown): Promise<ToolResult> {
  try {
    return plain({ ok: true, ...(await spec.run(normaliseArgs(input), ctx)) })
  } catch (err) {
    if (err instanceof ToolError) return plain({ ok: false, error: err.message, ...(err.fields ? { fields: err.fields } : {}) })
    console.error(`WebMCP tool ${spec.name} failed`, err)
    return { ok: false, error: `Unexpected error: ${err instanceof Error ? err.message : String(err)}` }
  }
}

/** The tools in the shape `modelContext.registerTool` expects. */
export function modelContextTools(): ModelContextTool[] {
  return TOOL_SPECS.map((spec) => ({
    name: spec.name,
    title: spec.title,
    description: spec.description,
    inputSchema: spec.inputSchema,
    annotations: { readOnlyHint: spec.readOnly },
    execute: (input: unknown) => runTool(spec, input),
  }))
}

/** REQ-MCP-01/02: registers the app's tools with the browser's WebMCP API when it exists. */
export const useWebMcpStore = defineStore('webmcp', {
  state: () => ({
    /** The browser offers WebMCP. */
    available: false,
    /** Names of the registered tools. */
    registered: [] as string[],
  }),
  getters: {
    active: (s) => s.registered.length > 0,
  },
  actions: {
    async start(opts: { navigate?: Navigate } = {}) {
      if (opts.navigate) ctx.navigate = opts.navigate
      if (starting) return starting
      starting = (async () => {
        const mc = getModelContext()
        this.available = !!mc
        if (!mc) return
        registration = await registerTools(mc, modelContextTools())
        this.registered = registration.registered
      })()
      return starting
    },

    stop() {
      registration?.unregister()
      registration = null
      starting = null
      ctx.navigate = null
      this.registered = []
    },

    /** Call a tool by name, as an agent would. */
    async call(name: string, input: unknown = {}): Promise<ToolResult> {
      const spec = TOOL_SPECS.find((t) => t.name === name)
      if (!spec) return { ok: false, error: `Unknown tool "${name}".` }
      return runTool(spec, input)
    },
  },
})
