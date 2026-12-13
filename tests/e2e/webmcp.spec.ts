import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { PDFDocument } from 'pdf-lib'
import { canvasElements, createPamphlet, waitSaved } from './helpers'

/**
 * REQ-MCP-*: a fake `document.modelContext` stands in for the browser's WebMCP API. It records
 * the registered tools, and the tests call `execute` the same way an in-browser agent would.
 */
type R = Record<string, any>

async function installFakeModelContext(page: Page) {
  await page.addInitScript(() => {
    const tools = new Map<string, any>()
    Object.defineProperty(document, 'modelContext', {
      configurable: true,
      value: {
        registerTool(tool: any, opts?: { signal?: AbortSignal }) {
          tools.set(tool.name, tool)
          opts?.signal?.addEventListener('abort', () => tools.delete(tool.name))
          return Promise.resolve()
        },
      },
    })
    ;(window as any).__webmcp = {
      names: () => [...tools.keys()],
      tool: (n: string) => {
        const t = tools.get(n)
        return t && { name: t.name, description: t.description, annotations: t.annotations, inputSchema: t.inputSchema }
      },
      call: (n: string, args: unknown) => tools.get(n).execute(args, { signal: new AbortController().signal }),
    }
  })
}

const callTool = (page: Page, name: string, args: unknown = {}) =>
  page.evaluate(([n, a]) => (window as any).__webmcp.call(n, a), [name, args] as const) as Promise<R>

async function ready(page: Page) {
  await installFakeModelContext(page)
  await page.goto('/')
  await expect(page.getByTestId('agent-tools')).toBeVisible()
}

test.describe('REQ-MCP-01/02 registration and badge', () => {
  test('REQ-MCP-01 with WebMCP all 13 tools are registered; badge shows the count', async ({ page }) => {
    await ready(page)
    const names = await page.evaluate(() => (window as any).__webmcp.names())
    expect(names).toHaveLength(13)
    expect(names).toEqual(expect.arrayContaining(['create_pamphlet', 'get_pamphlet', 'add_element', 'export_pdf']))
    const badge = page.getByTestId('agent-tools')
    await expect(badge).toHaveText('AI tools')
    await expect(badge).toHaveAttribute('title', /13 tools/)
  })

  test('REQ-MCP-07 read-only tools are annotated', async ({ page }) => {
    await ready(page)
    const hints = await page.evaluate(() =>
      ['list_pamphlets', 'get_pamphlet', 'add_element'].map((n) => (window as any).__webmcp.tool(n).annotations.readOnlyHint),
    )
    expect(hints).toEqual([true, true, false])
  })

  test('REQ-MCP-02 badge is translated', async ({ page }) => {
    await ready(page)
    await page.getByTestId('language').selectOption('da')
    await expect(page.getByTestId('agent-tools')).toHaveText('AI-værktøjer')
  })

  test('REQ-MCP-01 without WebMCP there is no badge and the app works', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto('/')
    await expect(page.getByTestId('new-pamphlet')).toBeVisible()
    await expect(page.getByTestId('agent-tools')).toHaveCount(0)
    await createPamphlet(page, { name: 'Plain' })
    expect(errors).toEqual([])
  })
})

test.describe('REQ-MCP-05/06 agent edits in the open tab', () => {
  test('REQ-MCP-06 create_pamphlet opens the editor; REQ-MCP-05 add_element shows on the canvas and is undoable', async ({ page }) => {
    await ready(page)
    const created = await callTool(page, 'create_pamphlet', { name: 'Agent made', foldType: 'trifold-z', paperSize: 'A3' })
    expect(created).toMatchObject({ ok: true, pamphlet: { name: 'Agent made', foldType: 'trifold-z', paperSize: 'A3', pageCount: 6 } })
    await expect(page.getByTestId('editor')).toBeVisible()
    await expect(page.getByTestId('doc-name')).toHaveValue('Agent made')
    await expect(page).toHaveURL(new RegExp(`#/edit/${created.pamphlet.id}$`))

    const added = await callTool(page, 'add_element', { panel: 3, type: 'text', properties: { text: 'Hello from an agent', fontSize: 24 } })
    expect(added.ok).toBe(true)
    await expect(page.getByTestId('panel-tab-2')).toHaveAttribute('aria-current', 'true')
    await expect(canvasElements(page)).toHaveCount(1)
    await expect(canvasElements(page).first()).toContainText('Hello from an agent')

    await page.getByTestId('undo').click()
    await expect(canvasElements(page)).toHaveCount(0)
    await page.getByTestId('redo').click()
    await expect(canvasElements(page)).toHaveCount(1)
  })

  test('REQ-MCP-05 tool changes are auto-saved and survive a reload', async ({ page }) => {
    await ready(page)
    await callTool(page, 'create_pamphlet', { name: 'Persist' })
    await callTool(page, 'add_element', { panel: 1, type: 'qr', properties: { data: 'https://example.com' } })
    await callTool(page, 'set_panel_background', { panel: 1, color: '#fef3e2' })
    await waitSaved(page)
    await page.reload()
    await expect(canvasElements(page)).toHaveCount(1)
    const doc = await callTool(page, 'get_pamphlet')
    expect(doc.panels[0]).toMatchObject({ background: '#fef3e2', elements: [{ type: 'qr', data: 'https://example.com' }] })
  })

  test('REQ-MCP-06 open_pamphlet from the library; document tools fail with no pamphlet open', async ({ page }) => {
    await ready(page)
    const noDoc = await callTool(page, 'get_pamphlet')
    expect(noDoc).toMatchObject({ ok: false, error: expect.stringContaining('open_pamphlet') })
    const { pamphlet } = await callTool(page, 'create_pamphlet', { name: 'Reopen me' })
    await page.getByTestId('nav-library').click()
    await expect(page.getByTestId('new-pamphlet')).toBeVisible()
    const list = await callTool(page, 'list_pamphlets')
    expect(list.pamphlets.map((p: R) => p.name)).toContain('Reopen me')
    expect(await callTool(page, 'open_pamphlet', { id: pamphlet.id })).toMatchObject({ ok: true })
    await expect(page.getByTestId('doc-name')).toHaveValue('Reopen me')
  })

  test('REQ-MCP-03 invalid input changes nothing and shows no error in the UI', async ({ page }) => {
    await ready(page)
    await callTool(page, 'create_pamphlet', { name: 'Strict' })
    const r = await callTool(page, 'add_element', { panel: 1, type: 'text', properties: { fontSize: 3.99 } })
    expect(r).toMatchObject({ ok: false, fields: { fontSize: 'Enter a value from 4 to 200.' } })
    await expect(canvasElements(page)).toHaveCount(0)
    await expect(page.getByTestId('undo')).toBeDisabled()
    const bad = await callTool(page, 'add_element', { panel: 9, type: 'text' })
    expect(bad.fields.panel).toMatch(/1 to 4/)
  })

  test('REQ-MCP-04 template content: English labels in a Danish UI, update_element by id', async ({ page }) => {
    await ready(page)
    await page.getByTestId('language').selectOption('da')
    const tpl = (await callTool(page, 'list_templates', { category: 'church', foldType: 'trifold-letter' })).templates[0]
    expect(tpl).toBeDefined()
    await callTool(page, 'create_pamphlet', { name: 'Kirkeblad', templateId: tpl.id })
    const doc = await callTool(page, 'get_pamphlet')
    expect(doc.panels.map((p: R) => p.label)).toEqual(['Cover', 'Inside flap', 'Inside left', 'Inside middle', 'Inside right', 'Back'])
    const text = doc.panels[0].elements.find((e: R) => e.type === 'text')
    const r = await callTool(page, 'update_element', { id: text.id, properties: { text: 'Julekoncert' } })
    expect(r.ok).toBe(true)
    await expect(page.getByTestId('canvas')).toContainText('Julekoncert')
  })

  test('REQ-MCP-04 update_pamphlet rename is shown in the editor', async ({ page }) => {
    await ready(page)
    await callTool(page, 'create_pamphlet', { name: 'Before' })
    expect((await callTool(page, 'update_pamphlet', { name: 'After', paperSize: 'A3' })).ok).toBe(true)
    await expect(page.getByTestId('doc-name')).toHaveValue('After')
    await expect(page.getByTestId('doc-paper')).toHaveValue('A3')
  })
})

test.describe('REQ-MCP-07 user stays in control', () => {
  for (const [answer, pages] of [
    ['confirm-ok', 8],
    ['confirm-cancel', 12],
  ] as const) {
    test(`REQ-MCP-07 removing booklet pages with content asks the user (${answer})`, async ({ page }) => {
      await ready(page)
      await callTool(page, 'create_pamphlet', { name: 'Booklet', foldType: 'booklet', pageCount: 12 })
      await callTool(page, 'add_element', { panel: 9, type: 'rect' })
      const pending = callTool(page, 'update_pamphlet', { pageCount: 8 })
      await expect(page.getByTestId('confirm-dialog')).toBeVisible()
      await page.getByTestId(answer).click()
      const r = await pending
      expect(r.ok).toBe(answer === 'confirm-ok')
      await expect(page.getByTestId(`panel-tab-${pages - 1}`)).toBeVisible()
      await expect(page.getByTestId(`panel-tab-${pages}`)).toHaveCount(0)
    })
  }
})

test.describe('REQ-MCP-08 export_pdf', () => {
  test('REQ-MCP-08 defaults: manual imposition downloaded with the pamphlet name', async ({ page }) => {
    await ready(page)
    await callTool(page, 'create_pamphlet', { name: 'Agent export' })
    await callTool(page, 'add_element', { panel: 1, type: 'text', properties: { text: 'Cover' } })
    const [download, result] = await Promise.all([page.waitForEvent('download'), callTool(page, 'export_pdf', { dpi: 150 })])
    expect(result).toMatchObject({ ok: true, fileName: 'Agent export.pdf', pages: 2, mode: 'manual', flipEdge: 'short' })
    expect(download.suggestedFilename()).toBe('Agent export.pdf')
    const doc = await PDFDocument.load(await readFile((await download.path())!))
    expect(doc.getPageCount()).toBe(2)
  })

  test('REQ-MCP-08 finisher mode on a booklet gives reading-order pages', async ({ page }) => {
    await ready(page)
    await callTool(page, 'create_pamphlet', { name: 'Reading', foldType: 'booklet', pageCount: 8 })
    const [download, result] = await Promise.all([
      page.waitForEvent('download'),
      callTool(page, 'export_pdf', { mode: 'finisher', dpi: 150 }),
    ])
    expect(result.pages).toBe(8)
    const doc = await PDFDocument.load(await readFile((await download.path())!))
    expect(doc.getPageCount()).toBe(8)
  })
})
