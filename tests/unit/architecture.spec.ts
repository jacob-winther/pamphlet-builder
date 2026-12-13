import { describe, expect, test } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(__dirname, '../../src')
const read = (dir: string) => readdirSync(join(root, dir)).map((f) => [f, readFileSync(join(root, dir, f), 'utf8')] as const)

describe('REQ-ARC-02 smart stores, stupid components', () => {
  test.each(read('components').filter(([f]) => f.endsWith('.vue') || f.endsWith('.ts')))(
    'component %s imports no stores, services or router',
    (_, src) => {
      expect(src).not.toMatch(/from ['"]@\/stores/)
      expect(src).not.toMatch(/from ['"]@\/services/)
      expect(src).not.toMatch(/from ['"]vue-router['"]/)
      expect(src).not.toMatch(/from ['"]pinia['"]/)
    },
  )
  test.each(read('domain'))('domain module %s is pure (no Vue, stores, services or DOM side effects)', (_, src) => {
    expect(src).not.toMatch(/from ['"](vue|pinia|vue-router)['"]/)
    expect(src).not.toMatch(/from ['"]@\/(stores|services|components)/)
    expect(src).not.toMatch(/\b(document|window|localStorage|indexedDB)\./)
  })
  test.each(read('views'))('view %s contains no business logic imports from services', (_, src) => {
    expect(src).not.toMatch(/from ['"]@\/services/)
  })
})

describe('REQ-ARC-03 hash routing', () => {
  test('router uses createWebHashHistory', () => {
    expect(readFileSync(join(root, 'router.ts'), 'utf8')).toMatch(/createWebHashHistory\(\)/)
  })
})

describe('REQ-MCP-01 WebMCP access is isolated', () => {
  const walk = (dir: string): string[] =>
    readdirSync(join(root, dir), { withFileTypes: true }).flatMap((d) =>
      d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)],
    )
  test('only services/modelContext.ts touches the browser modelContext API', () => {
    const users = walk('.').filter((f) => /\.(ts|vue)$/.test(f) && /\.modelContext\b/.test(readFileSync(join(root, f), 'utf8')))
    expect(users).toEqual([join('services', 'modelContext.ts')])
  })
})
