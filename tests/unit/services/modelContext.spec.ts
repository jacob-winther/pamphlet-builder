import { afterEach, describe, expect, test, vi } from 'vitest'
import { getModelContext, registerTools, type ModelContextTool } from '@/services/modelContext'

const tool = (name: string): ModelContextTool => ({
  name,
  description: name,
  inputSchema: { type: 'object' },
  execute: async () => ({ ok: true }),
})

afterEach(() => {
  delete (document as unknown as Record<string, unknown>).modelContext
  delete (navigator as unknown as Record<string, unknown>).modelContext
  vi.restoreAllMocks()
})

describe('REQ-MCP-01 feature detection (ECP 2.13 availability)', () => {
  test('I API missing → null', () => expect(getModelContext()).toBeNull())
  test('I modelContext without registerTool → null', () => {
    ;(document as unknown as Record<string, unknown>).modelContext = {}
    expect(getModelContext()).toBeNull()
  })
  test('V document.modelContext', () => {
    const mc = { registerTool: vi.fn() }
    ;(document as unknown as Record<string, unknown>).modelContext = mc
    expect(getModelContext()).toBe(mc)
  })
  test('V navigator.modelContext (older preview)', () => {
    const mc = { registerTool: vi.fn() }
    ;(navigator as unknown as Record<string, unknown>).modelContext = mc
    expect(getModelContext()).toBe(mc)
  })
  test('document.modelContext wins over navigator.modelContext', () => {
    const doc = { registerTool: vi.fn() }
    ;(document as unknown as Record<string, unknown>).modelContext = doc
    ;(navigator as unknown as Record<string, unknown>).modelContext = { registerTool: vi.fn() }
    expect(getModelContext()).toBe(doc)
  })
})

describe('REQ-MCP-01 registration', () => {
  test.each([
    ['promise (spec)', () => Promise.resolve(undefined)],
    ['undefined', () => undefined],
    ['handle with unregister (older preview)', () => ({ unregister: vi.fn() })],
  ])('V registerTool returns %s → registered with a signal', async (_, ret) => {
    const signals: AbortSignal[] = []
    const mc = { registerTool: vi.fn((_t: ModelContextTool, o?: { signal?: AbortSignal }) => (signals.push(o!.signal!), ret())) }
    const r = await registerTools(mc, [tool('a'), tool('b')])
    expect(r.registered).toEqual(['a', 'b'])
    expect(signals.every((s) => s instanceof AbortSignal && !s.aborted)).toBe(true)
    r.unregister()
    expect(signals.every((s) => s.aborted)).toBe(true)
  })
  test('unregister calls the older handle API and is idempotent', async () => {
    const handle = { unregister: vi.fn() }
    const r = await registerTools({ registerTool: () => handle }, [tool('a')])
    r.unregister()
    r.unregister()
    expect(handle.unregister).toHaveBeenCalledTimes(1)
  })
  test('I one tool refused (throws or rejects) → others still registered', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const mc = {
      registerTool: (t: ModelContextTool) => {
        if (t.name === 'bad') throw new Error('nope')
        if (t.name === 'worse') return Promise.reject(new Error('nope'))
        return undefined
      },
    }
    const r = await registerTools(mc, [tool('a'), tool('bad'), tool('worse'), tool('b')])
    expect(r.registered).toEqual(['a', 'b'])
  })
})
