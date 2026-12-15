# Changelog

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