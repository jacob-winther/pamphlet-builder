# Pamphlet Builder

Design foldable pamphlets in your browser and print them double-sided.

- **Formats:** A4 and A3. Flat, half-fold, tri-fold (letter/roll and Z), multi-sheet saddle-stitched booklets (8–64 pages), and
  *2 per sheet*: design one A5 pamphlet and get two copies on every A4 sheet, cut apart after printing.
- **Editor:** free-form canvas with text (incl. lists), images, shapes, lines, QR codes and tables. Snapping, safe-area guides, layers, locking, undo/redo. Paste images straight from the clipboard with Ctrl/Cmd + V.
- **Templates:** 18 built-in templates (business, events, restaurant, community, church) that work in A4 and A3, plus your own custom templates.
- **Print-ready PDF:**
  - *Manual fold*: pages imposed on the sheets for any duplex printer, with fold marks and flip-edge handling.
  - *Booklet printer*: reading-order pages for printers that impose, fold and staple themselves.
- **Private:** everything is stored in your browser (IndexedDB). Import/export as JSON files.
- **Languages:** English and Danish.
- **AI agents (WebMCP):** in browsers that support [WebMCP](https://webmachinelearning.github.io/webmcp/), the page registers tools
  (create, read, edit, export) so an AI agent in your browser can work on pamphlets in the open tab, with the same validation, undo and
  confirmations as the UI. There is no server: the tools run in the page. An "AI tools" badge in the header shows when they are available.

## Getting started

```bash
npm install
npm run dev
```

## Tests

```bash
npx playwright install chromium   # once
npm run test:all                  # type-check + unit (Vitest) + end-to-end (Playwright)
```

The tests are derived from the [requirements specification](docs/REQUIREMENTS.md) using equivalence
class partitioning and boundary value analysis. See the [test plan](docs/TEST-PLAN.md).

## Architecture

Vue 3 + TypeScript + Pinia with a strict *smart stores, stupid components* split. See [CLAUDE.md](CLAUDE.md).
