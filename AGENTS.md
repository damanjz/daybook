# Daybook: guide for AI coding assistants

Read this before changing anything. It applies to Claude, ChatGPT/Codex, Cursor, Copilot, Gemini, or any other assistant.

## What this is
A private, single-user work dashboard that any office worker sets up for their own job. It:
- starts with a five-step setup wizard (template, work types, fields, KPIs, review)
- lets each person define their own work types, fields, statuses and KPIs, and change them later in Settings
- lets each person rename the parts every entry has (Date, Work type, Title, Status, Notes). Never hard-code those words in the UI or CSV: use `D.label('date' | 'type' | 'title' | 'status' | 'notes' | 'titleHint')` from `js/store.js`
- logs work and shows their KPIs, charts and breakdowns for a date range, plus a clickable calendar
- records productivity screenshots with confirmed figures (offline OCR)
- cleans up meeting notes (offline formatter, optional AI)

It runs by **double-clicking `index.html`** on a locked-down work laptop: no server, no install, no internet. All data is in the browser's IndexedDB.

## Hard constraints (do not break these)
1. **Must work from `file://`.** That rules out:
   - ES modules (`type="module"`, `import`/`export` in app code)
   - `fetch()` or XHR of local files
   - Web Workers loaded from local files
   - a build step or bundler

   Use classic `<script src>` tags in `index.html`, in dependency order.
2. **No external CDN, font or script.** Everything ships in the folder. Network calls are allowed only for the optional AI rewrite.
3. **No frameworks or npm dependencies in the app.** Plain HTML, CSS and JavaScript. (`package.json` exists only to install Playwright for the tests.)
4. **Escape all user text.** Every value interpolated into HTML goes through `D.esc()`. Views build HTML with template strings, so a missing `esc` is an XSS bug.
5. **Dates are local `YYYY-MM-DD` strings.** Never store a `Date` or an ISO timestamp as a work date. Use the helpers in `js/util.js` (`D.today`, `D.addDays`, `D.parse`, `D.ymd`).
6. **Nothing is hard-coded to one job.** Work types, fields, statuses and KPIs come from the person's setup (`D.state.config`, `D.state.types`).
   - Never add logic that checks a specific type or field id (like `production` or `qty`) in app code.
   - Job-specific defaults belong in `js/templates.js` only.
7. **KPI rules live in one place: `D.kpiValue()` in `js/store.js`.** Do not compute totals anywhere else.
   - A KPI is `{ agg: count|sum|avg|min|max, field, filters[], match: all|any }`.
   - Each matching entry counts once.
   - The status value `D.DONE` ("@done") means any status the person marked as done.
   - Screenshot (snapshot) figures are **never** added to KPIs.
8. **API keys never go in settings, backups or exports.**
   - They live only in IndexedDB `kv` under key `aiKeys` (`D.setAiKey`, `D.getAiKey`).
   - `D.exportBackup()` must never include them.
   - Every AI call must show `D.confirm()` naming the destination first.
9. **Sample data is marked `sample: true`** and must stay removable (`D.removeSample()`).

## File map
| File | What it does |
|---|---|
| `index.html` | Shell: sidebar, main area, modal, script tags (order matters) |
| `css/app.css` | All styles. Design tokens at the top (`:root`). Breakpoints at 1240, 980 and 760 px at the bottom |
| `js/util.js` | Global `D` namespace: dates, formatting, `esc`, `download`, file reading |
| `js/db.js` | IndexedDB wrapper `D.db` (stores: `entries`, `notes`, `snapshots`, `types`, `kv`) |
| `js/store.js` | State (`D.state`), the setup (`config`), **KPI engine** (`D.kpiValue`, `D.breakdown`, `D.kpiTarget`), save and delete functions, version-1 migration, backup/restore, setup export/import, CSV |
| `js/templates.js` | Starter setups (Designer, Developer, Support, Sales, Finance, General, Blank) and their sample-data hints |
| `js/sample.js` | Removable demo data, generated for whatever setup is active |
| `js/editors.js` | Shared list + edit-panel editors for types, fields, statuses, KPIs and dashboard breakdowns (used by the wizard and Settings). The fields editor also renames the five parts every entry has (`config.labels`) |
| `js/wizard.js` | First-run setup wizard; shows while `settings.setupDone` is false |
| `js/ui.js` | Toast, modal, confirm, range bar, entry list items |
| `js/charts.js` | Hand-built SVG charts (daily stacked bars, sparklines, share bars) |
| `js/entry-form.js` | Add/edit entry modal, built from the type's fields (`D.fieldInput`, `D.readField`) |
| `js/notes-format.js` | Offline notes formatter (keyword sorting, `[Review]` flags) and a small Markdown renderer |
| `js/ai.js` | Optional AI rewrite: Ollama, OpenAI, Anthropic, Gemini, OpenRouter, direct or through the proxy |
| `js/views/*.js` | One file per screen: `overview`, `log`, `calendar`, `snapshots`, `notes`, `settings` |
| `js/app.js` | Router (`#/route`, `#/settings/<tab>`), render loop, wizard gate, `N` shortcut |
| `vendor/ocr/` | Offline Tesseract OCR (lazy-loaded). Do not edit; replace as a whole if upgrading |
| `proxy/ai-proxy.mjs` | Optional Node proxy that keeps API keys out of the browser |
| `desktop/` | Windows desktop app: Rust + Tauri 2 window around the same files. `src/main.rs` (window + `save_download` command), `tauri.conf.json`, `build.ps1` (copies the app into `desktop/dist`, runs `cargo build --release`, puts `Daybook.exe` in `desktop/out`) |
| `tests/` | Playwright end-to-end tests |

## How the app works
- **Rendering.**
  - Each view is `D.views.<name> = function (root) { root.innerHTML = ...; bind events }`.
  - Any data change calls a `D.save*` or `D.delete*` function in `store.js`. These write to IndexedDB, update `D.state`, and emit a change. `app.js` then re-renders the current view.
  - Don't patch the DOM by hand after saving; let the re-render do it.
- **Setup (config).**
  - Stored in IndexedDB `kv` key `config`, saved with `D.saveConfig(patch)`.
  - Shape: `{ version: 2, template, fields: [{ id, name, kind, unit, options[], required, showIf }], statuses: [{ name, done }], kpis: [...], dashboard: { chart, breakdowns: [{ field, kpi }] } }`.
  - Field kinds are listed in `D.FIELD_KINDS`. New fields get `f_` ids; template field ids are short words.
- **Entries.**
  - Shape: `{ id, date, type, title, status, notes, [fieldId]: value, createdAt, updatedAt, sample? }`.
  - `D.normalizeEntry` drops values for fields the type does not use and coerces numbers, durations (minutes), yes/no and multi-choice.
- **Work types.** Stored in the `types` store: `{ id, name, color, order, fields: [fieldId] }`.
- **Settings.** `D.state.settings` (name, range, AI, snapshot metric names, `setupDone`), saved with `D.saveSettings(patch)`.
- **Version-1 data** (fixed designer setup) is migrated once by `migrateV1()` in `store.js`, using the Designer template. Keep that working.
- **Snapshots.**
  - Shape: `{ id, image (Blob), imageName, from, to, metrics: [{ name, value, unit }] }`.
  - They are saved only when the user confirms.
  - They appear on a calendar day only when `from === to`.
- **Notes.**
  - Shape: `{ id, title, date, original, source, draft, mode: 'format' | 'ai', status: 'source' | 'draft' | 'approved', linkedEntryId }`.
  - `original` is never modified after creation.

## Common changes, where to make them
| Change | Where |
|---|---|
| A field or KPI for one person | Nothing to code: they add it in Settings > Fields or Settings > KPIs |
| New starter template (for example HR or Legal) | Add an entry to `D.TEMPLATES` and `D.TEMPLATE_ORDER` in `templates.js`. Copy the shape of an existing one, including `sample` hints. `tests/custom.mjs` checks every template automatically |
| New field kind (for example "rating") | Add it to `D.FIELD_KINDS` (`store.js`), handle it in `D.normalizeEntry`, `D.fieldInput` and `D.readField` (`entry-form.js`), `D.fmtValue` (`ui.js`), the operators in `editors.js` (`OPS_FOR`), and sample values (`sample.js`) |
| New KPI calculation (for example "percentage of") | Add it to `D.AGGS` and `D.kpiValue` (`store.js`), then to the KPI editor in `editors.js`; add a check in `tests/custom.mjs` |
| New screen | Create `js/views/<name>.js`, add its script tag before `js/app.js`, add it to `ROUTES` and `TITLES` in `app.js`, and add a nav link in `index.html` |
| Change colours, fonts or spacing | `:root` tokens in `css/app.css`. Starting type colours are in each template in `js/templates.js`, the colour choices in `D.TYPE_COLORS` (`js/store.js`), and a person's own types in Settings. Keep white text on badges at 4.5:1 contrast or better |
| New AI provider | Add it to `D.AI_PROVIDERS` and a call function in `js/ai.js`, add a translation branch in `proxy/ai-proxy.mjs`, and add a mocked case in `tests/ai.mjs` |
| Default snapshot metric names | `DEFAULT_SETTINGS` in `store.js`. Existing users change them in Settings > General |

## Desktop app
- **One codebase.** The desktop app uses the same `index.html`, `css`, `js` and `vendor`. Never fork app code for it.
- **Detecting the desktop app:** `window.__TAURI_INTERNALS__` exists only there. Use it only where the platform really differs.
- **Downloads.** Today `D.download` (`js/util.js`) is the only such place. In the desktop app it sends the bytes to the Rust `save_download` command, which writes to the Downloads folder.
- **Keep it light.** Don't add Tauri plugins or Rust crates unless a feature truly needs one. The release profile is tuned for size; the exe is about 8.6 MB.
- **Rebuild:** `powershell -ExecutionPolicy Bypass -File desktop\build.ps1` builds `desktop/out/Daybook.exe` and `Daybook-<version>-setup.exe` (NSIS: per-user, no admin, shortcuts, uninstaller; art in `desktop/icons`).
- **Test:** `npm run test:desktop` drives the real exe with a throwaway profile. `npm run test:installer` installs silently, runs the desktop and limit tests on the installed copy, then uninstalls and checks nothing is left (close Daybook first).
- **Limit test inside the app:** set `DAYBOOK_EXE` to an exe path, then run `npm run test:limits`.

## Brand and visual rules (measured; keep them true)
- **Logo:** the day-cell mark (a 3x3 grid with the centre lit). The master files are `brand/logo-mark.svg` and `logo-mark-reverse.svg`. In the app it is `D.LOGO` (`js/util.js`). Never redraw it.
- **Type:** two families: Cambria for display, Segoe UI for text. Use sizes from the scale only: 11.5, 12.5, 14, 17, 22, 28, 40 px (32 on phones).
- **Surfaces:** a hairline border OR a ground change, never a border plus a shadow. Show selection with an outline, not a shadow.
- **Labels:** sentence case. No all-caps, no tracked caps.
- **Copy:** no em or en dashes in visible text; use "to" for ranges. At most one middle dot per line; use commas inside lists. No marketing words (the list is in `tests/slop-audit.mjs`).
- **Motion:** animate named properties only (never `transition: all`), and switch everything off under `prefers-reduced-motion`.
- **Touch:** controls are at least 44 px on phones and touch screens.
- **Checking:** run `npm run audit` (`tests/slop-audit.mjs`). It measures all of the above at 375, 768 and 1440 px. The baseline is in `brand/audit/after.json`.

## Style rules
- **Code:** match the existing code: small functions, `D.$` / `D.$$` for DOM queries, template strings for markup, `const` by default.
- **Text the user sees:** plain words, short sentences, no emoji.
- **Errors:** say what to do next ("Use a whole number, 0 or more.").
- **Accessibility:**
  - Every input has a `<label>`.
  - Errors use `aria-invalid` plus a message linked with `aria-describedby`.
  - Keyboard focus stays visible (`:focus-visible`).
  - Calendar arrow keys must keep working.
- **Layout:** the same behaviour at every screen size. Check 1440 px wide and 390 px (phone) after any layout change.

## Check your work (required before saying a change is done)
One-time setup in this folder (needs Node 18+):
```powershell
npm install
```
Then:
```powershell
npm test
```
- `npm test` runs three suites:
  - `tests/e2e.mjs`: setup wizard, entries, KPIs, calendar, edit/delete, persistence, snapshots with OCR, notes, backup/restore.
  - `tests/custom.mjs`: custom fields, KPIs, targets, breakdowns, statuses, templates, setup sharing, version-1 upgrade, and every template rendering.
  - `tests/ai.mjs`: AI providers with mocked replies; uses no credits.
- Also run, when relevant:
  - `npm run test:limits`: 25,000 entries, oversized setups, hostile input, large files, with timings.
  - `npm run audit`: the anti-slop and polish measures.
- Tests start from an empty browser, so they go through the wizard (`finishSetup()` in `tests/_env.mjs`).
- All checks must pass.
- When you change behaviour, add or update a check in the same file.
```powershell
npm run shots
```
- Saves a screenshot of every screen at desktop and phone size to `tests/shots/`. Look at them after visual changes.

The tests use the installed Chrome or Edge. If neither is found, run `npx playwright install chromium`.

## Data safety
- Users' data exists only in their browser. Never change the IndexedDB database name (`daybook`) or store names without a migration in `db.js` (bump `VERSION`, handle `onupgradeneeded`).
- Changes to backup format must still restore older backups (`D.importBackup` in `store.js`).
- Before testing destructive changes on real data, tell the user to use **Settings > Data > Download backup**.
