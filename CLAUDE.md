# Pamphlet Builder: instructions for Claude

Browser-only Vue 3 + TypeScript + Pinia app for designing foldable A4/A3 pamphlets and
exporting print-ready PDFs (manual-fold imposition, or reading order for booklet printers).

## ⚠️ Mandatory change workflow

**Whenever anything is changed (feature, behaviour, bug fix, UI text that tests rely on),
keep the requirements and the tests in step, in this order:**

1. **Update the requirements** in [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md): add, change or
   retire `REQ-*` entries (never reuse an ID; mark retired ones *Retired*). Bump "Last updated".
   If the change follows from a new decision or assumption, record it in §1.1/§1.2.
2. **Update the test plan** in [`docs/TEST-PLAN.md`](docs/TEST-PLAN.md): add or adjust the
   equivalence classes (valid/invalid) and boundary values for every affected input, and keep the
   traceability matrix current.
3. **Update the end-to-end tests** in `tests/e2e/` so every new or changed requirement is
   covered by a user-level test, and the **unit tests** in `tests/unit/` for every new class and
   boundary. Test titles start with the requirement ID (e.g. `test('REQ-ELM-04 …')`).
4. **Run everything** and make sure it passes before calling the work done:
   `npm run test:all` (type-check + unit + e2e).

A change is not complete if requirements, test plan and tests disagree with the code.

## Commands

| Task | Command |
|---|---|
| Dev server | `npm run dev` |
| Type-check | `npm run typecheck` |
| Unit tests (Vitest) | `npm run test:unit` |
| End-to-end tests (Playwright, builds + previews on :4173) | `npm run test:e2e` |
| Everything | `npm run test:all` |
| Production build | `npm run build` |

First-time e2e setup: `npx playwright install chromium`.

## Architecture: smart stores, stupid components (REQ-ARC-02)

```
src/domain/      pure TypeScript: types, paper geometry, imposition, validation, geometry, schema, QR, factory
src/templates/   built-in template catalogue (layouts relative to panel size; text in en + da)
src/services/    side effects: IndexedDB repository, files/downloads, PDF assembly (pdf-lib), rasterizer, WebMCP API (modelContext.ts)
src/stores/      Pinia stores: ALL business logic and state (library, editor, templates, exporter, settings, notifications, dialogs, webmcp)
src/components/  presentational ONLY: props in, events out. No store/service/router/pinia imports.
src/views/       thin containers: read stores, pass props, map events to store actions
src/i18n/        en.ts (source of truth for keys) and da.ts (typed against en)
```

Rules (enforced by `tests/unit/architecture.spec.ts`):
- Components must not import from `@/stores`, `@/services`, `pinia` or `vue-router`.
  Ephemeral UI state (an input's text being typed, pointer tracking) is fine inside components.
- Domain modules are pure: no Vue, no DOM, no stores or services.
- Views don't call services directly; they go through stores.
- Validation lives in `src/domain/validation.ts`; stores reject invalid values and expose errors
  as i18n keys (`fieldErrors`, `Validation`); components only display them.
- Confirmations go through `useDialogsStore().ask()`; notifications through `useNotificationsStore()`.
- Only `src/services/modelContext.ts` touches the browser's `document.modelContext`/`navigator.modelContext`.

## WebMCP tools (REQ-MCP-*)

`src/stores/webmcpTools.ts` defines the agent tools (table 4.9.1 in the requirements), and
`src/stores/webmcp.ts` registers them at startup (`main.ts`) when the browser supports WebMCP.
Tools are thin adapters over existing store actions, so they get the UI's validation, undo and auto-save.
- **Adding or changing a UI feature?** Decide whether agents should get it too. If so, add or extend a tool
  and update table 4.9.1. A unit test checks that the table's tool names match `TOOL_SPECS`.
- Wrap a tool's document changes in `editor.transaction()` so one call is exactly one undo step.
- Tool text and errors are English (`tEn`, assumption A8). Return `{ok: true, …}` or throw `ToolError`.
- Never return image data URLs, and don't add tools that delete pamphlets or templates (A9).

## Conventions

- All geometry is in **millimetres** relative to the panel's top-left. Font sizes in pt.
  `PanelRenderer.vue` renders with CSS `mm` units, and the PDF rasterizer uses the same
  component, so screen and PDF match.
- Every user-visible string goes through vue-i18n. Add keys to `en.ts` first, then `da.ts`
  (TypeScript enforces matching keys). Don't use `@` or `|` in messages.
- Interactive elements get a stable `data-testid` for e2e tests.
- Pamphlet/template JSON files carry `kind` + `schemaVersion`. When the document shape changes,
  bump `SCHEMA_VERSION` in `src/domain/types.ts` and add a migration to `src/domain/schema.ts`.
- Routing uses hash history (GitHub Pages).

## Testing notes

- Vitest runs in happy-dom with `fake-indexeddb`; `tests/unit/setup.ts` installs an in-memory
  `localStorage` (Node ≥ 25 ships an incomplete global one).
- Don't use fake timers together with IndexedDB (fake-indexeddb stalls); use `vi.waitFor`.
- The PDF rasterizer needs a real browser; in unit tests replace it with `setRasterizer()`.
- e2e tests verify PDFs by parsing them with pdf-lib and reading the `PamphletLayout` info entry.
- On the canvas, a selected element is covered by its selection frame: use `clickElement()`
  from `tests/e2e/helpers.ts`.
- WebMCP e2e tests install a fake `document.modelContext` with `page.addInitScript` and call
  tools through `window.__webmcp.call()` (see `tests/e2e/webmcp.spec.ts`). Unit tests call
  `useWebMcpStore().call(name, args)` and must `stop()` the store afterwards.

## Deployment

GitHub Actions (`.github/workflows/ci.yml`) runs type-check, unit and e2e tests on every push
and pull request. Pushes to `main` deploy `dist/` to GitHub Pages only after the tests pass.
