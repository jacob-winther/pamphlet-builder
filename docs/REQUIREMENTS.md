# Pamphlet Builder: Requirements Specification

| | |
|---|---|
| Version | 1.2 |
| Status | Baseline + WebMCP + 2-up + clipboard images |
| Owner | jacob-winther |
| Last updated | 2026-12-13 |

> **Change rule:** this document is the source of truth. Every change to behaviour must
> update the affected requirement(s) here **and** the matching tests (see
> [`TEST-PLAN.md`](TEST-PLAN.md) and `CLAUDE.md`). Requirement IDs are stable: never
> reuse a retired ID; mark it *Retired* instead.

## 1. Purpose and scope

Pamphlet Builder is a browser-only web application for designing pamphlets on A4 or A3
paper. A pamphlet can be flat or folded (half-fold, tri-fold letter, tri-fold Z, or a
multi-sheet saddle-stitched booklet). It is printed on both sides of the paper. The
application exports a print-ready PDF either already imposed for manual folding, or in
reading order for printers with a booklet/fold finisher.

### 1.1 Decisions taken during elicitation

| # | Question | Decision |
|---|---|---|
| D1 | Storage | Browser only (IndexedDB) with JSON import/export. No backend, no accounts. |
| D2 | Print output | PDF export. |
| D3 | Fold types | Flat, half-fold, tri-fold letter (roll), tri-fold Z, multi-sheet booklet, and *2 per sheet* (id `two-up`): two identical flat pamphlets printed side by side and cut apart (added in v1.2). |
| D4 | Finisher printers | Two export modes: *Manual fold* (imposed) and *Booklet printer* (reading order + driver instructions). |
| D5 | Editor | Free-form canvas (drag, resize, rotate, snap, layers). |
| D6 | Elements | Text (incl. lists), images, shapes and lines, QR codes, tables. |
| D7 | Print preparation | Home/office level: safe-margin guides, optional fold marks, duplex flip-edge setting, RGB. No bleed/crop marks/CMYK. |
| D8 | Built-in templates | Categories: Business, Events, Restaurant, Community, Church. |
| D9 | Language | English and Danish, switchable (vue-i18n). |
| D10 | Hosting | Public GitHub repo `jacob-winther/pamphlet-builder`, CI on push/PR, GitHub Pages deploy from `main`. |
| D11 | Framework | Vue 3 + TypeScript + Pinia, "smart stores, stupid components". |
| D12 | AI agents | Support WebMCP: the page registers tools in the browser so an AI agent can create, read, edit and export pamphlets in the open tab. No server. |
| D13 | Clipboard images | An image copied to the system clipboard (from a browser, screenshot tool, image editor or file manager) can be pasted straight onto the active panel with Ctrl/Cmd + V. |

### 1.2 Assumptions (defaults chosen without asking; change them here if they are wrong)

- A1: Formatting of a text box applies to the whole box (no mixed formatting inside one box).
- A2: Fonts are web-safe system font stacks, so no fonts are downloaded.
- A3: The PDF is raster-based: each panel is rendered to an image at the chosen DPI, which keeps the PDF identical to the editor. Fold marks are vector.
- A4: Fold type and orientation are fixed when a pamphlet is created. To change them, create a new pamphlet. Paper size and booklet page count can be changed later.
- A5: Orientation (portrait/landscape) is selectable for *flat* pamphlets only. All folded formats, and *2 per sheet*, use portrait panels on a landscape sheet with vertical folds or cut lines.
- A6: Safe margin is 5 mm on every panel edge.
- A7: The latest Chromium is the reference browser for automated tests. Firefox, Safari and Edge are supported on a best-effort basis.
- A8: WebMCP tool names, descriptions and error messages are in English whatever the UI language, because they are read by AI agents, not shown to the user. Text an agent writes into a pamphlet is kept as given.
- A9: Agents cannot upload images or delete pamphlets and templates through tools. These need a person at the keyboard.
- A10: *2 per sheet* has portrait halves only (A4 sheet → two A5 pamphlets, A3 sheet → two A4 pamphlets). The sheet is cut along the middle; the cut line is marked with the fold marks.

## 2. Glossary

| Term | Meaning |
|---|---|
| Sheet | One physical piece of paper (A4 or A3). It has a front and a back side. |
| Panel | One logical page of the pamphlet as the reader sees it. The editor works on panels. |
| Reading order | The order a reader meets the panels, index 1…n. |
| Imposition | Arranging panels on sheet sides so the folded result reads in order. |
| Flip edge | The edge a duplex printer turns the sheet around: *short* or *long*. |
| Safe area | The panel area inside the safe margin; content outside it may be cut off. |
| Finisher | A printer unit that folds and/or staples (booklet maker, tri-folder). |

## 3. Architecture requirements

| ID | Requirement |
|---|---|
| REQ-ARC-01 | The app is a static single-page application built with Vue 3, TypeScript, Vite and Pinia, with no server component. This includes the WebMCP tools (4.9), which run in the page. |
| REQ-ARC-02 | **Smart stores, stupid components.** Components in `src/components` get data only through props and report user intent only through emitted events. They do not import stores, services or the router. Views in `src/views` are thin containers: they read stores and pass props, and they map events to store actions. All business logic lives in Pinia stores (`src/stores`) and pure domain modules (`src/domain`). Side effects (IndexedDB, PDF, rasterising, downloads) live in `src/services`. |
| REQ-ARC-03 | Routing uses hash history, so the build works from a GitHub Pages sub-path. |
| REQ-ARC-04 | Every interactive control has an accessible name, and a stable `data-testid` where end-to-end tests need it. |

## 4. Functional requirements

### 4.1 Internationalisation (I18N)

| ID | Requirement |
|---|---|
| REQ-I18N-01 | The UI is available in English (`en`) and Danish (`da`). |
| REQ-I18N-02 | On the first visit the language follows the browser language (`da*` → Danish, anything else → English). |
| REQ-I18N-03 | The user can switch language from the header at any time. The choice persists across reloads. |
| REQ-I18N-04 | Built-in template placeholder text is created in the UI language active when the pamphlet is created. Existing pamphlet content is never translated. |

### 4.2 Pamphlet library (LIB)

| ID | Requirement |
|---|---|
| REQ-LIB-01 | The start page lists all saved pamphlets, newest change first. Each shows name, paper size, fold type and last-changed date. With no pamphlets, an empty-state message is shown. |
| REQ-LIB-02 | The user creates a pamphlet by entering a **name**, choosing **paper size** (A4, A3) and **fold type**, plus **orientation** (flat only) and **page count** (booklet only), and starting **blank** or from a **template**. |
| REQ-LIB-03 | Name validation: after trimming whitespace, a name must be 1–100 characters. Invalid names show an inline error and block creation and renaming. |
| REQ-LIB-04 | Booklet page count: an integer that is a multiple of 4 in the range 8–64. Default 8. Invalid values show an inline error and block creation. |
| REQ-LIB-05 | A pamphlet can be renamed (same rules as REQ-LIB-03). |
| REQ-LIB-06 | A pamphlet can be duplicated. The copy is named "Copy of ‹name›" ("Kopi af ‹name›" in Danish), truncated to 100 characters, and gets new IDs. |
| REQ-LIB-07 | A pamphlet can be deleted after confirmation. Cancelling keeps it. |
| REQ-LIB-08 | A pamphlet can be exported as a `.pamphlet.json` file. |
| REQ-LIB-09 | A pamphlet file can be imported. The import is rejected with a specific message when the file is not valid JSON, not a pamphlet file, from a newer schema version, or has invalid content. An imported pamphlet gets new IDs and appears in the library. |

### 4.3 Persistence (PER)

| ID | Requirement |
|---|---|
| REQ-PER-01 | Pamphlets, custom templates and settings are stored in the browser (IndexedDB for documents, localStorage for settings). Changes in the editor are auto-saved within 1 second, and survive a page reload. |
| REQ-PER-02 | The editor shows the save state (*Saved*, *Saving…*, *Save failed*). |
| REQ-PER-03 | A storage failure (for example, quota exceeded) shows an error notification. The in-memory document is kept, so the user can export it. |

### 4.4 Formats and geometry (FMT)

| ID | Requirement |
|---|---|
| REQ-FMT-01 | Paper sizes (portrait, mm): A4 = 210 × 297, A3 = 297 × 420. |
| REQ-FMT-02 | Panel count and geometry per fold type (L = long side, S = short side of the paper): see table 4.4.1. |
| REQ-FMT-03 | Panel names, in reading order, are shown in the panel navigator and the export preview: see table 4.4.2. |
| REQ-FMT-04 | Changing the paper size of an existing pamphlet scales all element positions, sizes, font sizes, stroke widths and corner radii by the ratio of the paper widths (A4→A3 ×297/210; A3→A4 ×210/297). |
| REQ-FMT-05 | Changing the booklet page count adds blank pages, or removes pages, directly before the back cover. Removing pages that contain elements needs confirmation. The REQ-LIB-04 bounds apply. |
| REQ-FMT-06 | Fold type and orientation cannot be changed after creation (A4, A5). |

**Table 4.4.1: panel geometry**

| Fold type | Sheet orientation | Panels | Panel size |
|---|---|---|---|
| Flat | as chosen (portrait or landscape) | 2 (front, back) | full sheet |
| Half-fold | landscape | 4 | L/2 × S (A4 → 148.5 × 210) |
| Tri-fold letter | landscape | 6 | Two "full" panels per side of W = (L + 2)/3, and one fold-in panel of W − 2 mm (A4: 99.67 / 97.67) |
| Tri-fold Z | landscape | 6 | L/3 × S (A4 → 99 × 210) |
| Booklet (n pages) | landscape | n (8–64, step 4) | L/2 × S |
| 2 per sheet | landscape | 2 (front, back) | L/2 × S (A4 → 148.5 × 210 = A5; A3 → 210 × 297 = A4) |

**Table 4.4.2: panel names in reading order**

| Fold type | Panel 1 … n |
|---|---|
| Flat | Front, Back |
| Half-fold | Cover, Inside left, Inside right, Back |
| Tri-fold letter | Cover, Inside flap, Inside left, Inside middle, Inside right, Back |
| Tri-fold Z | Cover, Panel 2, Panel 3, Panel 4, Panel 5, Back |
| Booklet | Cover, Page 2 … Page n−1, Back |
| 2 per sheet | Front, Back |

### 4.5 Editor (EDT)

| ID | Requirement |
|---|---|
| REQ-EDT-01 | The editor shows a panel navigator listing all panels by name. Selecting one shows it on the canvas. |
| REQ-EDT-02 | The canvas shows the active panel at a zoom level of 25–400 % (steps: 25, 50, 75, 100, 125, 150, 200, 300, 400; default "fit"). |
| REQ-EDT-03 | Guides that can be switched on and off: safe-area outline (default on) and a 5 mm grid (default off). Snap-to-grid is a separate toggle (default off). |
| REQ-EDT-04 | Toolbar actions add a text box, image, rectangle, ellipse, line, QR code or table to the active panel. The new element is centred on the panel and selected. |
| REQ-EDT-05 | Clicking an element selects it. Clicking empty canvas or pressing Escape clears the selection. |
| REQ-EDT-06 | Elements move by drag or arrow keys (1 mm; Shift + arrow 10 mm). While dragging, element edges and centre snap to panel edges, panel centre and safe-margin lines within 2 mm. With snap-to-grid on, positions not snapped to a guide are rounded to the 5 mm grid. |
| REQ-EDT-07 | Elements resize with 8 handles (4 corners, 4 edges); the opposite edge or corner stays fixed. Minimum size is 2 mm in each dimension (lines: 2 mm long, 1 mm thick). QR codes always stay square. Shift + corner drag keeps the aspect ratio. |
| REQ-EDT-08 | Elements rotate with a rotation handle (Shift snaps to 15°) or a numeric field. Rotation is normalised to the range [0, 360). |
| REQ-EDT-09 | Layer commands: bring forward, send backward, bring to front, send to back. |
| REQ-EDT-10 | Delete (Delete/Backspace key or button), duplicate (Ctrl/Cmd + D: copy offset by +5 mm, +5 mm) and copy/paste (Ctrl/Cmd + C / V), also between panels. Ctrl/Cmd + V prefers an image on the system clipboard (REQ-ELM-07). |
| REQ-EDT-11 | An element can be locked. A locked element cannot be moved, resized, rotated or deleted until it is unlocked; its properties are read-only except the lock toggle. |
| REQ-EDT-12 | Undo/redo of every document change, up to 50 steps (Ctrl/Cmd + Z, Ctrl/Cmd + Shift + Z or Ctrl + Y, and toolbar buttons). One drag, resize or rotate gesture is one step. A new change after an undo clears the redo stack. |
| REQ-EDT-13 | The properties panel edits position (x, y), size (w, h) in mm, rotation, and the type-specific properties (4.6). Invalid input shows an inline error and leaves the document unchanged. |
| REQ-EDT-14 | An element whose (rotated) bounding box crosses the safe margin shows a warning in the properties panel. Positions are clamped so at least min(5 mm, element size) of the element stays inside the panel. |
| REQ-EDT-15 | Each panel has a background colour (default white). |
| REQ-EDT-16 | Keyboard shortcuts do nothing while focus is in a text input. |

### 4.6 Elements (ELM)

| ID | Requirement |
|---|---|
| REQ-ELM-01 | **Text:** content (multi-line), font family (Sans, Serif, Mono, Rounded, Condensed, Display), font size 4–200 pt, colour, bold, italic, underline, alignment (left, centre, right, justify), line height 0.8–3.0, list style (none, bullet, numbered: one item per line). |
| REQ-ELM-02 | **Image:** upload PNG, JPEG, WebP or GIF up to 10 MB (10 485 760 bytes). Other types and larger files are rejected with a message. Properties: fit (cover/contain), opacity 0–100 %, corner radius 0–50 mm, replace image. |
| REQ-ELM-03 | **Shape:** rectangle, ellipse or line. Fill colour or "no fill" (not for lines), stroke colour, stroke width 0–20 mm, corner radius 0–50 mm (rectangles), opacity 0–100 %. |
| REQ-ELM-04 | **QR code:** data (1 character up to the capacity of the chosen error-correction level), error correction L/M/Q/H, foreground and background colour. Empty or over-capacity data is rejected with a message. |
| REQ-ELM-05 | **Table:** 1–30 rows and 1–10 columns, editable cells, header-row toggle, font family, font size 4–200 pt, text colour, border colour, header background. Add/remove row/column respecting the bounds. |
| REQ-ELM-06 | Colours are 6-digit hex (`#rrggbb`). Other values are rejected. |
| REQ-ELM-07 | **Paste image from the clipboard:** Ctrl/Cmd + V in the editor, with focus outside text fields and an image on the system clipboard, adds that image to the active panel as an upload does (REQ-ELM-02: same types and size limit and messages; sized to its aspect ratio, centred, selected, one undo step). With no image on the clipboard, Ctrl/Cmd + V pastes the element copied in the editor (REQ-EDT-10). Copying an element in the editor (Ctrl/Cmd + C) replaces the system clipboard, so Ctrl/Cmd + V always pastes the most recently copied thing. |

### 4.7 Templates (TPL)

| ID | Requirement |
|---|---|
| REQ-TPL-01 | At least 17 built-in templates ship in the categories Business, Events, Restaurant, Community and Church. Every fold type is covered by at least two templates, and every category by at least three. |
| REQ-TPL-02 | Every built-in template can be created in both A4 and A3. Its layout is defined relative to panel size, so it fits either. |
| REQ-TPL-03 | The template gallery shows every template with a preview, name, category and fold type. It can be filtered by category (including "My templates") and fold type. |
| REQ-TPL-04 | Creating from a template fixes fold type, orientation and (booklets) page count to the template's values. Paper size and name are chosen by the user. |
| REQ-TPL-05 | The current pamphlet can be saved as a custom template with a name (rules as REQ-LIB-03). It appears under "My templates". |
| REQ-TPL-06 | Custom templates can be deleted after confirmation. Built-in templates cannot be deleted. |
| REQ-TPL-07 | Custom templates can be exported as `.template.json` and imported (validation as REQ-LIB-09). |
| REQ-TPL-08 | A custom template saved in one paper size and used in another is scaled as in REQ-FMT-04. |

### 4.8 PDF export (EXP)

| ID | Requirement |
|---|---|
| REQ-EXP-01 | The export dialog offers two modes: **Manual fold** (imposed sheets for any duplex printer) and **Booklet printer** (for printers with a finisher). |
| REQ-EXP-02 | **Manual fold imposition** (sheet sides as seen from the front of each side, left to right): see table 4.8.1. Output page size = sheet size. Page order: sheet 1 front, sheet 1 back, sheet 2 front, … |
| REQ-EXP-03 | **Booklet printer mode:** for half-fold and booklet, the PDF has one page per panel, at panel size, in reading order 1…n. The printer driver's booklet function does the imposition. For flat, tri-fold and 2 per sheet the output is the same as Manual fold (finishers fold imposed sheets; 2 per sheet needs no folding). |
| REQ-EXP-04 | **Duplex flip edge** (Manual fold mode): *short* or *long*. Default: short edge for landscape sheets, long edge for portrait sheets. When the chosen edge differs from the natural edge of the sheet orientation (landscape → short, portrait → long), every back side is rotated 180° (positions mirrored, panels upside down) so it prints the right way up. |
| REQ-EXP-05 | **Fold marks** (Manual fold mode, fold types with folds; default on): 4 mm vector tick marks at the top and bottom edge of each fold line on every sheet side. For *2 per sheet* the marks show the cut line in the middle. |
| REQ-EXP-06 | Resolution: 150 or 300 DPI (default 300). |
| REQ-EXP-07 | The dialog shows a schematic preview of every output page, with panel names in their positions, and printing instructions for the chosen mode and fold type (duplex setting, flip edge, booklet or fold setting on the printer, and how to fold by hand). For *2 per sheet* the instructions say to cut each sheet in half, and that each sheet gives two pamphlets, so half as many copies are needed. |
| REQ-EXP-08 | PDF metadata: Title = pamphlet name, Creator = "Pamphlet Builder", and a custom info entry `PamphletLayout` holding JSON `{mode, foldType, paperSize, flipEdge, pages: [{side, sheet, width, height, slots: [{panel, x, y, width, height, rotated}]}]}` (mm, panel = 1-based reading-order index). |
| REQ-EXP-09 | Export shows progress (panels rendered / total). Failures show an error notification, and the dialog stays open. |
| REQ-EXP-10 | The downloaded file name is the pamphlet name with characters outside `[A-Za-z0-9 _-æøåÆØÅ]` replaced by `_`, plus `.pdf`. |

**Table 4.8.1: manual imposition (panel numbers in reading order)**

| Fold type | Front side (L→R) | Back side (L→R) |
|---|---|---|
| Flat | 1 | 2 |
| Half-fold | 4, 1 | 2, 3 |
| Tri-fold letter | 2 (fold-in, narrow), 6, 1 | 3, 4, 5 (fold-in, narrow) |
| Tri-fold Z | 1, 2, 3 | 6, 5, 4 |
| Booklet, sheet *i* (0-based), n pages | n−2i, 1+2i | 2+2i, n−1−2i |
| 2 per sheet | 1, 1 (two copies) | 2, 2 (two copies) |

### 4.9 AI agent tools (MCP, WebMCP)

| ID | Requirement |
|---|---|
| REQ-MCP-01 | When the browser offers WebMCP (`document.modelContext`, or `navigator.modelContext` in earlier previews), the app registers the tools in table 4.9.1 when it starts. Each tool is registered with an `AbortSignal`, so it can be unregistered. When WebMCP is not offered, or registering fails, the app works as before and shows no error. |
| REQ-MCP-02 | The header shows an "AI tools" badge when at least one tool is registered. Its tooltip gives the number of tools. Without WebMCP there is no badge. |
| REQ-MCP-03 | Tool inputs follow the same rules as the UI: names as REQ-LIB-03, page count as REQ-LIB-04, element properties as REQ-EDT-13 and REQ-ELM-01..06, paper size, fold type and orientation as REQ-FMT-01/02, export options as REQ-EXP-01/04/05/06, table size as REQ-ELM-05. An invalid or missing input returns `{ok: false, error, fields?}` with English messages, and nothing changes. |
| REQ-MCP-04 | Every tool returns a JSON object. Success is `{ok: true, …}`. Panels are numbered 1…n in reading order, as in REQ-FMT-03. Measurements are in mm and font sizes in pt. Image data is never returned: an image's `src` is replaced by `"[image]"`. |
| REQ-MCP-05 | Changes made through tools go through the same stores as the UI. They show up in the open editor at once, are auto-saved (REQ-PER-01) and are undoable. Each tool call that changes the document is exactly one undo step. A call that fails leaves no undo step. |
| REQ-MCP-06 | `create_pamphlet` and `open_pamphlet` open the pamphlet in the editor. Document tools (`get_pamphlet`, element tools, `set_panel_background`, `update_pamphlet`, `undo`, `redo`, `export_pdf`) need an open pamphlet. Without one they return an error naming `open_pamphlet`. Unknown pamphlet, template or element IDs, and panel numbers outside 1…n, return an error. |
| REQ-MCP-07 | Safety: read-only tools carry `readOnlyHint: true`. There are no tools that delete pamphlets or templates (A9). Removing booklet pages with content asks the user for confirmation as in REQ-FMT-05. When the user cancels, the tool returns an error. Locked elements cannot be changed (REQ-EDT-11). |
| REQ-MCP-08 | `export_pdf` exports the open pamphlet with the given options (defaults as REQ-EXP-01/04/05/06: manual, natural flip edge, fold marks on, 300 DPI) and downloads it as in REQ-EXP-10. It returns the file name and the number of PDF pages. |
| REQ-MCP-09 | Tools can be called in any order and from any route. A tool never leaves the UI in a broken state: after an error the open editor and library stay usable. |

**Table 4.9.1: WebMCP tools**

| Tool | Read-only | Input | Effect / result |
|---|---|---|---|
| `list_pamphlets` | yes | none | All saved pamphlets, newest first: id, name, paperSize, foldType, orientation, pageCount, updatedAt (ISO 8601). |
| `list_templates` | yes | `category?`, `foldType?` | Templates in the UI language: id, name, description, category, foldType, orientation, pageCount, builtIn. |
| `create_pamphlet` | no | `name`, `paperSize?` (A4), `foldType?` (half), `orientation?` (portrait, flat only), `pageCount?` (8, booklet only), `templateId?` | Creates and opens the pamphlet. A template fixes fold type, orientation and page count (REQ-TPL-04). Returns the id and summary. |
| `open_pamphlet` | no | `id` | Opens the pamphlet in the editor. Returns its summary. |
| `get_pamphlet` | yes | none | The open pamphlet: summary, safe margin, active panel, selected element id, and every panel (number, label, width, height, background, elements with all properties). |
| `add_element` | no | `panel`, `type` (text, rect, ellipse, line, qr, table), `properties?` | Adds the element (centred, as REQ-EDT-04), then applies the properties. Tables also take `rows` (array of string arrays, 1–30 × 1–10, all rows the same length). Shows that panel and selects the element. Returns the element. |
| `update_element` | no | `id`, `properties` | Changes the element's properties (and `rows` for tables). Shows its panel and selects it. Returns the element. |
| `delete_element` | no | `id` | Deletes the element. |
| `set_panel_background` | no | `panel`, `color` | Sets the panel background (REQ-EDT-15). |
| `update_pamphlet` | no | `name?`, `paperSize?`, `pageCount?` (booklet only); at least one | Rename (REQ-LIB-05), change paper size (REQ-FMT-04), change booklet page count (REQ-FMT-05). |
| `undo` / `redo` | no | none | As REQ-EDT-12. Returns whether anything was undone or redone. |
| `export_pdf` | no | `mode?`, `flipEdge?`, `dpi?`, `foldMarks?` | See REQ-MCP-08. |

## 5. Non-functional requirements

| ID | Requirement |
|---|---|
| REQ-NFR-01 | Works in current Chromium-based browsers; Firefox and Safari best effort. |
| REQ-NFR-02 | Exporting an 8-page A4 booklet at 300 DPI completes in under 30 s on a typical laptop. |
| REQ-NFR-03 | The app works offline once loaded. No data leaves the browser. |
| REQ-NFR-04 | CI runs type-check, unit tests and end-to-end tests on every push and pull request. `main` deploys to GitHub Pages only when they pass. |
| REQ-NFR-05 | Every requirement is covered by at least one automated test; the traceability matrix in `TEST-PLAN.md` is kept current. |
