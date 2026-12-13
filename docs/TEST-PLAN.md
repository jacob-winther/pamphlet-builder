# Test Plan: Equivalence Class Partitioning and Traceability

This plan derives tests from [`REQUIREMENTS.md`](REQUIREMENTS.md) using **equivalence class
partitioning (ECP)** together with **boundary value analysis (BVA)** at the edges of every
ordered class. Each input is split into classes whose members the system must treat the same
way. One representative per class is tested, plus each boundary value.

Notation: **V** = valid class, **I** = invalid class. Test IDs refer to `describe`/`test`
titles, which always start with the requirement ID they verify (for example
`REQ-LIB-03 …`), so `grep -r "REQ-LIB-03" tests/` finds every test for a requirement.

## 1. Test levels

| Level | Tool | Location | Scope |
|---|---|---|---|
| Unit | Vitest + happy-dom + fake-indexeddb | `tests/unit/**` | Pure domain modules (geometry, imposition, validation, schema, templates), Pinia stores with mocked side effects, architecture rules. |
| End-to-end | Playwright (Chromium) | `tests/e2e/**` | User flows through the built app: library, creation, editor, templates, import/export, PDF output (parsed with pdf-lib), i18n, persistence. |

Run: `npm run test:unit`, `npm run test:e2e`, or all with `npm run test:all`.

## 2. Equivalence classes

### 2.1 Pamphlet name (REQ-LIB-03, REQ-LIB-05, REQ-TPL-05)

| Class | Representative / boundaries | Expected |
|---|---|---|
| V1 1–100 chars after trim | `"A"` (1), `"Summer"`, 100 × `"x"` | accepted, stored trimmed |
| V2 surrounding whitespace | `"  Concert  "` | accepted as `"Concert"` |
| V3 non-ASCII | `"Kirkeblad æøå"` | accepted |
| I1 empty | `""` | `validation.nameRequired` |
| I2 whitespace only | `"   "` | `validation.nameRequired` |
| I3 > 100 chars | 101 × `"x"` | `validation.nameTooLong` |
| I4 not a string | `null`, `42` | `validation.nameRequired` |

### 2.2 Paper size (REQ-FMT-01) and fold type (REQ-FMT-02)

| Input | Valid classes | Invalid classes |
|---|---|---|
| Paper size | V: `A4`, `A3` | I: any other string (`A5`, `Letter`), non-string |
| Fold type | V: `flat`, `half`, `trifold-letter`, `trifold-z`, `booklet`, `two-up` | I: other strings (`gatefold`) |
| Orientation | V: `portrait`, `landscape` (flat only); folded types and `two-up` forced to portrait | I: other strings |

Every valid paper × fold combination (2 × 6 = 12) is tested for panel count and size
(unit). End-to-end tests use pairwise coverage: every fold type at least once, and every paper
size with folded and flat layouts.

### 2.3 Booklet page count (REQ-LIB-04, REQ-FMT-05)

| Class | Representatives (BVA) | Expected |
|---|---|---|
| V1 multiple of 4 in [8, 64] | **8** (min), 12, 32, **64** (max) | accepted |
| I1 below range | **4**, 0, −8 | `validation.pageCountRange` |
| I2 above range | **68**, 100 | `validation.pageCountRange` |
| I3 in range, not multiple of 4 | **10**, 63 | `validation.pageCountMultiple` |
| I4 not an integer | 8.5, NaN, empty | `validation.pageCountInteger` |

Changing page count on an existing booklet:

| Class | Expected |
|---|---|
| Increase (8 → 12) | 4 blank pages inserted before the back cover; back cover content kept |
| Decrease, removed pages empty | removed without confirmation |
| Decrease, removed pages have content, confirm | removed |
| Decrease, removed pages have content, cancel | unchanged |
| Same value | no change, no history step |

### 2.4 Numeric element properties (REQ-ELM-01..05, REQ-EDT-07/08/13)

| Property | Valid class (boundaries) | Invalid classes |
|---|---|---|
| Font size (pt) | [**4**, **200**] | < 4 (**3.99**, 0, −1), > 200 (**200.01**), NaN |
| Line height | [**0.8**, **3.0**] | **0.79**, **3.01**, NaN |
| Stroke width (mm) | [**0**, **20**] | **−0.01**, **20.01** |
| Corner radius (mm) | [**0**, **50**] | **−1**, **50.01** |
| Opacity | [**0**, **1**] (UI 0–100 %) | **−0.01**, **1.01** |
| Width/height (mm) | [**2**, 1000]; line height [**1**, 1000] | **1.99**, 0, negative, > 1000 |
| Position x/y (mm) | [−1000, 1000], then clamped so ≥ min(5 mm, size) stays visible | > 1000, NaN |
| Rotation | any finite number → normalised to [0, 360): −90 → 270, 360 → 0, 725 → 5 | NaN, Infinity |

### 2.5 Colours (REQ-ELM-06)

| Class | Representative | Expected |
|---|---|---|
| V lower/upper-case 6-digit hex | `#1a2b3c`, `#ABCDEF` | accepted |
| I 3-digit hex | `#abc` | `validation.color` |
| I missing hash | `1a2b3c` | rejected |
| I non-hex chars | `#ggg000` | rejected |
| I named colour | `red` | rejected |
| V/I fill null | `null` (shape fill only) | accepted only for `fill` |

### 2.6 Image upload (REQ-ELM-02)

| Class | Representative | Expected |
|---|---|---|
| V supported type, size in (0, 10 MiB] | PNG 1 KB; JPEG; WebP; GIF; exactly **10 485 760 B** | accepted |
| I unsupported type | `text/plain`, `image/svg+xml`, `application/pdf` | `validation.imageType` |
| I too large | **10 485 761 B** | `validation.imageSize` |
| I empty | 0 B | `validation.imageEmpty` |

### 2.7 QR code data (REQ-ELM-04)

| Class | Representative | Expected |
|---|---|---|
| V 1 char | `"a"` | accepted |
| V typical URL | `https://example.com` | accepted |
| V at capacity for level | 2953 bytes at L | accepted |
| I empty | `""` | `validation.qrEmpty` |
| I over capacity | 2954 bytes at L; 1300 chars at H | `validation.qrTooLong` |
| I raising error correction makes existing data too long | data fits L, switch to H | rejected, level unchanged |

### 2.8 Table size (REQ-ELM-05)

| Class | Representative | Expected |
|---|---|---|
| V rows in [**1**, **30**], cols in [**1**, **10**] | 1×1, 3×2, 30×10 | accepted |
| I rows 0 / 31 | remove last row; add 31st row | operation refused |
| I cols 0 / 11 | remove last column; add 11th column | operation refused |

### 2.9 Import files (REQ-LIB-09, REQ-TPL-07)

| Class | Representative | Expected |
|---|---|---|
| V current-version pamphlet file | exported file | imported with new ids |
| V older schema version | `schemaVersion: 0`, otherwise valid | imported |
| I not JSON | `"hello"` | `import.errors.invalidJson` |
| I JSON but wrong kind | `{}`; a template file imported as a pamphlet | `import.errors.wrongKind` |
| I newer schema version | `schemaVersion: 99` | `import.errors.newerVersion` |
| I invalid content | bad paper size; panel count ≠ fold type; booklet with 10 panels; element with width 0; unknown element type; empty name; bad colour | `import.errors.invalidContent` |

### 2.10 Export (REQ-EXP-01..10)

| Input | Classes |
|---|---|
| Mode × fold | manual × {flat, half, letter, Z, booklet, two-up}; finisher × {half, booklet} (reading order) and finisher × {flat, letter, Z, two-up} (same as manual) |
| 2 per sheet (two-up) | front = panel 1 twice, back = panel 2 twice, each at A5 (A4 paper) / A4 (A3 paper); one cut mark line at L/2; long-edge flip rotates both back copies; instructions mention cutting and "2 pamphlets per sheet" |
| Flip edge × sheet orientation | landscape+short (V, natural); landscape+long (backs rotated); portrait+long (natural); portrait+short (backs rotated); finisher reading order (never rotated) |
| Paper | A4, A3 (page size in points: A4 landscape 841.89 × 595.28; A3 landscape 1190.55 × 841.89) |
| Booklet pages | 8 (2 sheets → 4 PDF pages), 64 (16 sheets → 32 PDF pages) |
| DPI | 150, 300; anything else ignored |
| Fold marks | on/off; ignored for flat and for reading-order output |
| File name | `Summer/Concert?` → `Summer_Concert_.pdf`; `Kirkeblad æøå` kept |

Every booklet imposition is also checked by a property-style test: for every
n ∈ {8, 12, …, 64}, each panel appears exactly once, and facing pages on each side sum to n + 1.

### 2.11 Editor interaction (REQ-EDT-*)

| Feature | Classes |
|---|---|
| Snap (REQ-EDT-06) | distance ≤ 2 mm to a guide → snapped; > 2 mm → free; grid on and no guide → rounded to 5 mm; grid off → free |
| Clamp (REQ-EDT-14) | inside; partly outside (allowed); fully outside → clamped to keep 5 mm visible; element smaller than 5 mm → keeps its full size visible |
| Margin status | inside safe area; crossing 5 mm margin; crossing panel edge; rotated element whose bounding box crosses the margin |
| Resize | each handle class (corner, edge); below minimum → clamped to minimum; Shift keeps ratio; QR always square; rotated element keeps the opposite corner fixed |
| Locked | move, resize, delete and property edits refused; unlock allowed; duplicate allowed (copy unlocked) |
| History | change → undo → redo; new change after undo clears redo; 51 changes → only 50 undoable; gesture = 1 step; gesture without movement = 0 steps |
| Shortcuts | focus in input → ignored; Ctrl/Cmd variants; arrows with/without Shift; Delete with/without selection |
| Clipboard | paste on the same panel at the same position (offset +5 mm); paste on another panel (same position) |

### 2.12 Language (REQ-I18N-*)

| Class | Representative | Expected |
|---|---|---|
| Browser `da*` | `da`, `da-DK` | Danish |
| Browser other | `en-GB`, `de`, `nb` | English |
| No browser languages | `[]`, `undefined` | English |
| Saved setting overrides browser | saved `da`, browser `en` | Danish |
| Template created in `da` | Danish placeholder text; later switching to `en` does not translate it |

### 2.13 WebMCP tools (REQ-MCP-*)

Unit tests call the tools through the `webmcp` store with a fake `modelContext`. End-to-end
tests install a fake `document.modelContext` with `page.addInitScript`. It records the registered
tools, and the tests call `execute` the same way a browser agent would.

**Availability (REQ-MCP-01/02)**

| Class | Representative | Expected |
|---|---|---|
| V `document.modelContext` present | fake with `registerTool` | all 13 tools registered with a signal; badge shows "13" |
| V only `navigator.modelContext` (older preview) | fake on navigator | tools registered |
| V `registerTool` returns a promise (spec) / object with `unregister` (older preview) / undefined | each | registered; `stop()` aborts the signal and calls `unregister` when present |
| I API missing | no `modelContext` | nothing registered, no badge, no error, app works |
| I `modelContext` without `registerTool` | `{}` | treated as missing |
| I `registerTool` throws for one tool | throws on `undo` | others registered; failed one left out of the count |
| Start twice | `start()` called twice | tools registered once |

**Document state (REQ-MCP-06)**

| Class | Expected |
|---|---|
| No pamphlet open + document tool | `ok: false`, error mentions `open_pamphlet`; nothing changes |
| Pamphlet open | tool works on it |
| Unknown pamphlet / template / element id | `ok: false` |

**Inputs (REQ-MCP-03): classes per input, reusing §2.1–2.10**

| Input | Valid classes | Invalid classes |
|---|---|---|
| `name` | as §2.1 V1–V3 | §2.1 I1–I4, missing |
| `paperSize` | `A4`, `A3`, omitted (A4) | `A5`, `7` |
| `foldType` | the five fold types, omitted (half) | `gatefold` |
| `orientation` | `portrait`, `landscape` (flat); omitted; ignored → portrait for folded types | `diagonal` |
| `pageCount` | §2.3 V1 (8, 64) for booklets; omitted (8) | §2.3 I1–I4 (4, 68, 10, 8.5); given for a non-booklet in `update_pamphlet` |
| `templateId` | built-in id, custom id | unknown id |
| `panel` | integer 1 (min) and n (max) | **0**, **n + 1**, 1.5, `"1"` |
| element `type` | text, rect, ellipse, line, qr, table | `image` (A9), `circle`, missing |
| `properties` | any valid set from §2.4/§2.5/§2.7; omitted / `{}` on add | invalid value (fontSize **3.99**, colour `red`), unknown field, non-object; on update: empty `{}` |
| table `rows` | 1×1, 30×10, same length rows | 0 rows, **31** rows, **11** columns, ragged rows, non-string cell |
| locked element | `{locked: false}` only | any other property |
| `update_pamphlet` | one or more of name / paperSize / pageCount | none given |
| `mode` / `flipEdge` / `dpi` / `foldMarks` | §2.10 values, omitted (defaults) | `fold`, `top`, **200**, `"yes"` |

**History and confirmation (REQ-MCP-05/07)**

| Class | Expected |
|---|---|
| `add_element` with valid properties | one undo step removes the element |
| `add_element` with an invalid property | no element added, no undo step |
| `update_element` with several properties | one undo step |
| `undo` with nothing to undo / `redo` with nothing to redo | `ok: true, changed: false` |
| `update_pamphlet` removing booklet pages with content: confirm / cancel | pages removed / `ok: false`, unchanged |
| Read-only tools | `readOnlyHint: true`; the others false |

**Results (REQ-MCP-04/08)**

| Class | Expected |
|---|---|
| `get_pamphlet` with an image element | `src` is `"[image]"` |
| Panel numbering | first panel 1, labels as table 4.4.2 (English) |
| `export_pdf` defaults on a half-fold | download `<name>.pdf`, 2 PDF pages, manual mode |
| `export_pdf` finisher on an 8-page booklet | 8 PDF pages in reading order |
| Changes visible in the UI | element added by a tool appears on the canvas; autosaved and still there after reload |

### 2.14 Paste image from the clipboard (REQ-ELM-07, REQ-EDT-10)

| Class | Representative | Expected |
|---|---|---|
| V image on the clipboard | PNG; JPEG; WebP; GIF; exactly **10 485 760 B** | image added to the active panel, centred, aspect kept, selected, one undo step |
| V image and text on the clipboard (browser "Copy image") | PNG + HTML/text | image added |
| V several files, one is an image | text file + PNG | the image is added |
| I unsupported image type | `image/svg+xml`, `image/bmp` | `validation.imageType`, nothing added |
| I too large | **10 485 761 B** | `validation.imageSize`, nothing added |
| I empty image | 0 B | `validation.imageEmpty` |
| No image, element copied in the editor | internal clipboard set | element pasted (REQ-EDT-10) |
| No image, nothing copied | text only / empty clipboard | nothing happens, browser default not blocked |
| Focus in a text field | paste into the properties panel | normal text paste, no image added |
| Copy an element after copying an image elsewhere | Ctrl/Cmd + C on an element, then Ctrl/Cmd + V | the element is pasted (the system clipboard was replaced) |
| Export or save-as-template dialog open | paste | ignored |

## 3. Traceability matrix

| Requirement | Unit tests | End-to-end tests |
|---|---|---|
| REQ-ARC-01/02 | `architecture.spec.ts` | (whole suite) |
| REQ-ARC-03 | `architecture.spec.ts` | navigation in all specs (hash URLs) |
| REQ-ARC-04 | n/a | all specs (`data-testid`, roles) |
| REQ-I18N-01..04 | `i18n.spec.ts`, `stores/settings.spec.ts`, `templates.spec.ts` | `i18n.spec.ts` |
| REQ-LIB-01..09 | `stores/library.spec.ts`, `schema.spec.ts` | `library.spec.ts`, `import-export.spec.ts` |
| REQ-PER-01..03 | `stores/editor.spec.ts`, `stores/library.spec.ts` | `library.spec.ts` (reload), `editor.spec.ts` |
| REQ-FMT-01..06 | `paper.spec.ts`, `factory.spec.ts`, `stores/editor.spec.ts` | `library.spec.ts`, `editor.spec.ts` |
| REQ-EDT-01..16 | `geometry.spec.ts`, `stores/editor.spec.ts` | `editor.spec.ts` |
| REQ-ELM-01..07 | `validation.spec.ts`, `stores/editor.spec.ts` | `elements.spec.ts`, `clipboard.spec.ts` |
| REQ-TPL-01..08 | `templates.spec.ts`, `stores/templates.spec.ts` | `templates.spec.ts` |
| REQ-EXP-01..10 | `imposition.spec.ts`, `pdf.spec.ts`, `stores/exporter.spec.ts` | `pdf-export.spec.ts` |
| REQ-MCP-01..09 | `services/modelContext.spec.ts`, `stores/webmcp.spec.ts`, `architecture.spec.ts` | `webmcp.spec.ts` |
| REQ-NFR-02 | n/a | `pdf-export.spec.ts` (8-page A4 booklet at 300 DPI within the timeout) |
| REQ-NFR-04 | CI workflow `.github/workflows/ci.yml` | |
| REQ-NFR-05 | this matrix | |

## 4. Maintenance rules

1. A new or changed requirement gets new or updated ECP rows here **before** the code changes.
2. Each new valid or invalid class gets at least one test, and each new boundary gets a BVA value.
3. Test titles start with the requirement ID.
4. A retired requirement keeps its row, marked *Retired*, and its tests are removed.
