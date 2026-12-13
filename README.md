# Pamphlet Builder

Design foldable pamphlets in your browser and print them double-sided.

- **Formats:** A4 and A3. Flat, half-fold, tri-fold (letter/roll and Z), and multi-sheet saddle-stitched booklets (8–64 pages).
- **Editor:** free-form canvas with text (incl. lists), images, shapes, lines, QR codes and tables. Snapping, safe-area guides, layers, locking, undo/redo.
- **Templates:** 16 built-in templates (business, events, restaurant, community, church) that work in A4 and A3, plus your own custom templates.
- **Print-ready PDF:**
  - *Manual fold*: pages imposed on the sheets for any duplex printer, with fold marks and flip-edge handling.
  - *Booklet printer*: reading-order pages for printers that impose, fold and staple themselves.
- **Private:** everything is stored in your browser (IndexedDB). Import/export as JSON files.
- **Languages:** English and Danish.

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
