# Changelog

## 0.9.0

### Added
- New component `RadarChart` (spider chart): 3–8 axes, 1–6 series, non-negative values per axis, optional `max` (defaults to a rounded observed max; must be ≥ observed max if supplied), `format` ("number" | "currency" | "percent"), `showLegend` (default true), `showAxisValues` (default true), optional `size` (120–640, default 400). Server-rendered SVG with four polygon grid rings, spokes, axis labels around the perimeter, per-series translucent filled polygons in the 8-series categorical palette, tick labels along the top spoke, and legend swatches matching polygon strokes. Accessible `<title>` on the SVG; no color-only meaning.
- Registered in `DashboardGridSpec` union, `contracts`, and `@m4tic/core` exports (additive). Reuses donut legend markup and palette colors for consistency.
- 7 new fixtures rendered via `brandId: "default"` in light and dark, plus a dark kitchen-sink composition with GaugeChart, DonutChart, and DataTable.

### Internal
- 212 tests passing (19 new). Existing tests and all document hashes unchanged (no snapshots reset). No schema removals or renames. No new dependencies.

## 0.8.0

### Added
- `DonutChart` variant prop: `variant: "donut"` (default) or `"pie"` (inner radius 0). New optional `innerRadiusRatio` (0–0.9, default 0.6) controls the donut hole; ignored for `pie`. Existing donut behavior unchanged.
- New component `MultiRingDonut`: 1–4 concentric rings of 2–6 positive segments each, optional center label/value, `legendMode` "shared" | "perRing", `format`. Repeated segment labels across rings share colors (cycle after 8 unique labels).
- New component `GaugeChart`: arc (`180°`, default) or circle (`360°`) gauge for a numeric `value` within `[min, max]` (default `min=0`); optional `segments` for colored threshold ranges, `showTicks`, `showValue`, `unit`, `format`. Out-of-range values rejected at spec parse.
- New component `RadialProgress`: thick full-circle ring progress with `value`/`max`, optional `thickness`, `tone` ("accent" | "success" | "warning" | "danger"), center label/value. Out-of-range values rejected.
- Shared polar geometry module reused by DonutChart, MultiRingDonut, GaugeChart, RadialProgress.
- New semantic fill tokens (`--dk-fill-success` `#CCFF33`, `--dk-fill-warning` `#FF9900`, `--dk-fill-danger` `#FF3333`, `--dk-fill-neutral` `#9A9AA6`, `--dk-fill-accent` = brand accent) for large filled shapes (gauge segments, radial progress tones). Identical in light and dark; distinct from semantic foreground/background tokens used for text and badges. Legend swatches and segment fills reference the same tokens and resolve to identical colors.
- 13 new fixtures rendered via `brandId: "default"` in light and dark, plus a combined dark `phase2-polar-kitchen-sink-dark` preview.

### Internal
- 193 tests passing (33 new across polar components, fill tokens, geometry). Existing tests and default donut HTML unchanged; no snapshots reset. No new dependencies. No schema fields removed or renamed; `DashboardGrid` union extended additively.

## 0.7.0

### Added
- New ChartCard types (series-reference alternative): `area`, `combo` (bar + line overlay via `y2`), `scatter`, `bubble` (with `sizeKey`). Existing `line` and `bar` unchanged when new modifiers are absent.
- Stacking modifiers: `stacked: true` for bar and area; `normalized: true` (with stacked) renders 100% stacked bar/area with percentage axis.
- `orientation: "horizontal"` for bar charts (single, grouped, stacked, normalized).
- Point limits per type: 50 per series for line/bar/area; 200 for scatter; 100 for bubble — explicit errors on exceed, no silent truncation.
- `MetricCard` opt-in `sparkline: number[]` (2–64 values) with optional `sparklineTone` ("accent" | "success" | "danger"); renders an inline mini line SVG with no axes.
- New chart types use the Phase 0 8-series palette; area fills are translucent derivations of the series color.
- Legend toggles (`interactive: true`) work for all series-capable new types; controls (`controls: true`) work for line, bar, area, stacked, normalized, horizontal, and combo, with a type selector limited to valid types for the current spec shape. Scatter and bubble reject `controls: true` with a concise validation error.
- Theme-aware native scrollbar styling: Firefox `scrollbar-color` and Chrome/Edge `::-webkit-scrollbar` styles on chart/table scroll wrappers using `--brand-color-border` / `--brand-color-muted` tokens, plus per-mode `color-scheme` so scrollbars match light and dark surfaces.
- Fixtures (20) all rendered through `brandId: "default"` in light and dark, plus a dark kitchen-sink and controls-area fixture.

### Changed
- Schema refinements validate invalid combinations at spec-parse time: `normalized` requires `stacked`; `orientation` only with bar; `y2` required for combo and rejected otherwise; `sizeKey` required for bubble and rejected otherwise; scatter/bubble require numeric x and y.

### Internal
- Shared pure SVG engine refactored into series-resolution, scales/ticks, layout, per-type geometry, serializer modules; VM server/browser parity tests extended to new controls-capable types.
- 153 tests passing (26 new chart-type tests + scrollbar + autofill). Nine CSS-dependent document hash snapshots refreshed (behavioral assertions intact); no legacy non-CSS hashes changed. No new dependencies. No schema fields removed or renamed.

## 0.6.1

### Fixed
- `packages/core/src/base-dark.json` and `base-light.json` now match the Phase 0 M4TIC design tokens. Previously the base files still held the old colors (`#0f172a`, `#1e293b`, `#10b981`, Inter), so a call with `brandId: "default"` and `mode: "dark"` (the common case) emitted the old blue palette via `--brand-color-*` even though Phase 0's `--dk-*` tokens were defined. Phase 0 fixtures used a synthetic brand id that didn't load the base files, so they looked correct while Claude's output didn't.
- Base dark palette: bg `#09090B`, surface `#111115`, border `#2A2A31`, text `#F7F7F9`, muted `#9A9AA6`, accent `#8B5CF6`, accentStrong `#7440DC`, accentSoft `#C6A8FF`, hover `#1E1E24`.
- Base light palette: bg `#F7F7F9`, surface `#FFFFFF`, border `#DCDCE3`, text `#09090B`, muted `#686873`, accent `#8B5CF6`, accentStrong `#7440DC`, accentSoft `#C6A8FF`, hover `#EEEEF3`.
- Font stacks updated to Xolonium (headings) and Exo 2 (body) with system fallbacks.

### Internal
- 124 tests passing (2 new default-brand regressions asserting `#09090B` for dark and `#F7F7F9` for light when `brandId: "default"`). No schema changes; `packages/core/src` TypeScript untouched.

## 0.6.0

### Changed
- Visual refresh using the M4TIC design-token layer (`--dk-*`): light and dark backgrounds, surfaces, borders, muted text, accent and focus ring. Existing `--brand-*` overrides still take precedence for the roles they define.
- 8-color categorical chart palette (electric violet, cyan, pink, orange, lime, yellow, light violet, deep violet) shared by donut and chart series, identical in light and dark.
- Semantic tokens for success / warning / danger / neutral used by trends and future badges.
- Typography stacks: Xolonium for headings/labels/buttons, Exo 2 for body. Font-family references only — no @font-face or network requests; embedding pages supply the fonts or fall back to system sans.
- Polished cards, tables, controls, chart axes/labels, donut, leaderboard, metric cards, progress bars. Focus-visible rings and dark-mode contrast addressed.
- Chart controls and table filter inputs now emit `name` + `id` + `autocomplete="off"`, removing Chrome's "form field has neither an id nor a name" console warning.

### Added
- `packages/renderer-html/src/icons.ts`: 16 built-in icons (`home`, `chart`, `table`, `wallet`, `settings`, `bell`, `search`, `calendar`, `user`, `sun`, `moon`, `arrow-up`, `arrow-down`, `dots`, `external`, `check`), single-path, `viewBox="0 0 24 24"`, `currentColor`, traced from M4TIC source PNGs. Not yet rendered in components — Phase 4 (dashboard shell/header/sidebar/activity feed) will consume them.
- `.dk-icon` CSS class (1em sizing, currentColor, vertical-align middle) ready for icon rendering.

### Internal
- 122 tests passing (108 previous + 12 Phase 0 + 2 icon additions). Build, typecheck, and `pnpm demo` clean.
- 4 byte-identical snapshots reset to the 0.6.0 baseline (3 in `chart-card.controls.test.ts`, 1 in `chart-card.interactive.test.ts`). No behavioral assertions removed.
- No new runtime dependencies. No schema changes; `packages/core/src` untouched.
- Repository metadata now points to `github.com/M4TIC-tech/DashM4tic` (applied on this publish).

## 0.5.0

### Added
- `ChartCard` opt-in `controls: true` (series-reference alternative): renders a control panel to switch chart type, X, Y, seriesBy, and aggregate in the browser. The SVG re-renders client-side from datasets embedded in the HTML; the server still renders the initial SVG.
- Array `dataRef` on the series-reference ChartCard: multiple dataset refs render a dataset selector; switching datasets rebuilds X/Y/seriesBy options and preserves compatible selections where possible.
- Shared SVG geometry between server and client renderer, guarded by a VM test comparing client-rendered SVG to the server's initial SVG (including date-typed X-axis; timezone-less ISO timestamps interpreted as UTC for deterministic parity).
- 2 MiB cap on embedded dataset JSON with a concise MCP error (no HTML written when exceeded). Embedded JSON is escaped (`<`, `>`, `&`, quotes, U+2028/U+2029) to prevent script breakout.

### Changed
- When `controls` is absent or false, output is byte-identical to 0.4.0 (regression-tested). 3a `interactive: true` behavior is unchanged.

### Internal
- 108 tests passing (20 new). Build, typecheck, and `pnpm demo` clean.
- No new dependencies. READMEs document `controls`, array `dataRef`, the 2 MiB limit, and CSP notes for the inline script.

### Known visual polish for a future release
- Curated categorical series palette (OKLCH or hand-tuned) for better perceptual separation at 6–8 series (replaces `color-mix`-derived colors).
- Control panel styling pass (brand-consistent select styling, spacing, sizing).
- Add `name`/`id` (or `autocomplete="off"`) to control `<select>` elements to silence Chrome's autofill heuristic warning.

## 0.3.0

### Added
- Multi-series `ChartCard`: third props alternative accepting `dataRef`, `x`, `y`, optional `seriesBy` and `aggregate` (`sum` | `avg` | `count` | `min` | `max`), and `format`. Rows are grouped by `seriesBy` into separate series, each rendered in a distinct brand-derived color with a responsive legend. Supports multi-line and grouped-bar charts. Date-like x values are sorted chronologically. 50-point-per-series limit with explicit errors.
- 8-color chart series palette and legend styles, matching the donut color-mix approach.

### Changed
- `ChartCard` props union now has 3 alternatives (inline `data`; `dataRef` + `labelKey`/`valueKey`; `dataRef` + `x`/`y`/`seriesBy`). Existing inline and simple-reference chart HTML remains byte-identical in regression tests.

### Internal
- 69 tests passing (19 new). Build, typecheck, and `pnpm demo` clean.
- No new dependencies, no client-side JavaScript.

### Known visual polish for a future release
- The 8-series palette is derived from `color-mix` off the brand accent. Readable, but a hand-tuned categorical palette (e.g. OKLCH or curated hues) would improve perceptual separation and harmony across 6–8 series.

## 0.2.1

### Fixed
- `render_preview` output directory resolution. Previously used `path.resolve(process.cwd(), "output")`, which fails with EPERM on Windows when Claude Desktop launches the server from `C:\WINDOWS\System32`. Resolution order is now: explicit `outputPath` argument → `DASHBOARD_KIT_OUTPUT_DIR` environment variable → writable `process.cwd()/output` → `os.tmpdir()/dashboard-kit/output` (always writable). Explicit destinations create parent directories and return concise errors on write failure. Success messages always include the absolute file path.

### Added
- Optional `outputPath` field on `render_preview` tool schema for callers that want to control placement.

### Internal
- 50 tests passing (7 new for output resolution). Build and typecheck clean.

## 0.2.0

### Added
- `inspect_dataset` MCP tool: reads JSON, CSV, or XLSX files server-side and returns a compact summary (columns/types, row count, 3 sample rows) without exposing raw data to the model context. Registered dataset names are reusable for the lifetime of the server process; absolute file paths always work.
- `ChartCard` now accepts `dataRef` with `labelKey`/`valueKey` mappings as an alternative to inline `data`. Existing inline specs remain valid (Zod union).
- `DataTable` `dataRef` now also accepts file paths and named dataset references.

### Changed
- `render_preview` no longer returns the full HTML document in the tool response. It writes `output/dashboard-preview.html` (relative to `process.cwd()`) and returns only a short success message with the absolute path. This closes a large token leak in agent conversations.
- File and dataset errors return concise text MCP error results.

### Internal
- Added SheetJS CE 0.20.3 from the official CDN tarball for CSV/XLSX parsing.
- 43 tests passing (16 new). Build, typecheck, demo, and MCP smoke tests green.

## 0.1.5

### Added
- `mode` field (`"light" | "dark"`) is now exposed on the `validate_spec` and `render_preview` MCP tool schemas. Agents can request dark mode without supplying a brand file path. Brand file overrides still take precedence when provided.
- DataTable client-side pagination. When `pageSize < totalRows`, the renderer emits working Prev/Next controls with a lightweight inline script that slices rows without a full page reload. Sorting is preserved across pages. Single-page, empty, and omitted-`pageSize` tables render no pagination UI at all.

### Internal
- 27 tests passing (13 donut edge cases, 8 pagination, 6 mode). Build and typechecks clean.

## 0.1.4

### Fixed
- DashboardGrid no longer clips bottom rows when `height` is omitted. Root container uses `min-height: 100vh/100dvh` with intrinsic content sizing; explicit `height` creates a dedicated `overflow: auto` scrolling wrapper (never `overflow: hidden`).
- DonutChart rewritten to use filled SVG arc `<path>` geometry instead of `stroke-dasharray`/`pathLength` on `<circle>`. Fixes broken horseshoe rendering on small containers and enables proper 100% rings.
- DonutChart renderer is defensive beyond the MCP schema (single-slice, zero, empty, negative cases unit-tested directly; `DonutChartSpec` unchanged at 2–6 strictly positive).