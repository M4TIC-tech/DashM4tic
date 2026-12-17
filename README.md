# DashM4tic

**Cut your AI agent's token bill by ~92% on repetitive UI generation while guaranteeing brand consistency and schema validation.**

Agents are great at logic, but terrible at writing HTML/CSS from scratch. Every time you ask an agent to "build a dashboard", it burns thousands of tokens writing boilerplate `<table>` markup, guessing hex codes, and inventing CSS layouts.

`DashM4tic` is a Model Context Protocol (MCP) server that gives agents a declarative UI language. Instead of generating code, the agent outputs a tiny JSON spec. The kit validates it against Zod schemas and renders pixel-perfect, responsive, brand-compliant HTML.

> The GitHub repository is **DashM4tic**. Published npm packages remain under the `@m4tic` scope (`@m4tic/mcp-server`, `@m4tic/renderer-html`, `@m4tic/core`).

## The Numbers

We benchmarked Claude Sonnet 5.5 (High effort) generating a variety of UI layouts.

| Task | Raw HTML (Baseline) | JSON Spec (With Kit) | Reduction |
| :--- | :--- | :--- | :--- |
| Build a data table | 2,533 tokens | 134 tokens | **94.7%** |
| Build a KPI card | 1,028 tokens | 76 tokens | **92.6%** |
| Side-by-side layout | 3,189 tokens | 197 tokens | **93.8%** |
| Brand-constrained | 2,986 tokens | 177 tokens | **94.1%** |
| Complex multi-element | 4,131 tokens | 244 tokens | **94.1%** |
| Full dashboard grid | 3,214 tokens | 519 tokens | **83.8%** |

**Average token reduction: 92.2%**

*Read the full [Benchmark Results](packages/benchmarks/RESULTS.md).*

## Components

- **`DataTable`** — Sortable, paginated table with sticky headers and empty state. Optional client-side filtering (`filterable: true`).
- **`MetricCard`** — KPI card with trend indicators (up/down/flat).
- **`ChartCard`** — Inline SVG bar and line charts. Supports inline data, simple `dataRef` + `labelKey`/`valueKey`, or multi-series references with `x`/`y`/`seriesBy`/`aggregate`. Optional legend/type interactivity (`interactive: true`) and browser-side exploration controls (`controls: true`).
- **`DonutChart`** — SVG donut/pie variants with a legend and configurable `innerRadiusRatio`.
- **`MultiRingDonut`** — Concentric rings with shared-label colors, shared/per-ring legends, and optional center text.
- **`GaugeChart`** — Semi/full-circle gauge with optional semantic thresholds and ticks.
- **`RadialProgress`** — Single-tone progress ring with a center value and label.
- **`RadarChart`** — SVG radar/spider chart comparing inline series across 3–8 axes.
- **`Leaderboard`** — Ranked list with trend indicators and truncation.
- **`ProgressBar`** — Labelled progress track with percentage fill.
- **`DashboardGrid`** — 12-column responsive layout container. Place components side-by-side by assigning a span (1-12) to each child. Collapses to a single column on mobile.

## How it works

1. The agent calls `list_components` to see what's available.
2. The agent outputs a JSON spec (e.g., `{ "component": "DataTable", "props": { "dataRef": "query_1" } }`).
3. The MCP server validates the spec against a strict Zod schema.
4. The server renders the HTML, injecting brand tokens (colors, fonts, spacing) automatically, and saves `output/dashboard-preview.html` in the MCP working directory.
5. `render_preview` returns only `Success: Dashboard rendered and saved to <absolute_path>`. Open that file to review the dashboard; the HTML never enters the tool response.

The agent references datasets instead of copying their rows into specs. Legacy inline ChartCard data remains supported.

## Inspect and reference datasets

Call `inspect_dataset` with `{ "path": "./data/sales.xlsx", "sheet": "Sales" }`.
Absolute paths also work. Relative paths and the preview output are resolved from
`process.cwd()` of the MCP server, so launch it with your workspace as its working
directory. Files must be accessible on the machine running the server.

The response contains a short `dataRef`, column names and inferred types, the full
row count, and only the first three sample rows. Sample strings over 256 characters
are truncated and flagged with `sampleTruncated`. The complete dataset stays local.

- `.json`: an array of flat records, for example `[{ "region": "NA", "revenue": 875000 }]`.
- `.csv`: a header row and data rows; quoted commas, multiline fields, and UTF-8 BOMs are supported.
- `.xlsx`: use the optional `sheet` name or the first non-empty worksheet. The first populated row supplies headers. Saved formula results are read; formulas are not recalculated.

Dates are normalized to ISO strings. CSV numbers and booleans are inferred
conservatively; leading-zero identifiers stay strings. Mixed columns are reported
as `mixed`. Missing files, empty sheets, and invalid headers return short text
errors so the agent can request a corrected path or sheet name.

Use the returned name in a DataTable's existing `dataRef`, or bind a ChartCard:

```json
{
  "component": "ChartCard",
  "props": {
    "type": "bar",
    "dataRef": "dataset.<returned-id>",
    "labelKey": "region",
    "valueKey": "revenue",
    "format": "currency"
  }
}
```

Replace the example reference with the actual value returned by `inspect_dataset`.
A direct file path can also be used as `dataRef` without inspection; it selects
the default worksheet. Registered names preserve the inspected worksheet and last
for the server process; re-inspect after restarting. Existing named fixtures such
as `query.revenue_by_region` continue to work.

ChartCard accepts exactly one of `dataRef` or legacy inline `data`. Reference
mappings default to `label` and `value`. Referenced charts retain the 1–50-point
limit and require finite numeric values; summarize larger datasets before charting.
`validate_spec` checks spec shapes; dataset availability and mapped values are
checked during rendering. Each successful render replaces the previous preview.
File reading and parsing stay in the MCP server; renderers receive resolved rows.

## Multi-series charts

A ChartCard can also use a series-reference shape: `dataRef` (string or array of strings) with `x`, `y`, optional `seriesBy`, `aggregate`, and `format`.

```json
{
  "component": "ChartCard",
  "props": {
    "type": "line",
    "title": "Revenue by Country",
    "dataRef": "dataset.<returned-id>",
    "x": "date",
    "y": "revenue",
    "seriesBy": "country",
    "aggregate": "sum",
    "format": "currency"
  }
}
```

- `type`: `"line"` or `"bar"`. Bars become grouped bars when `seriesBy` is set.
- `x`: numeric or ISO date/time column; points are always sorted by X (chronological for dates).
- `y`: numeric value column.
- `seriesBy`: optional grouping column. Each unique value becomes a separate series with its own color and legend entry.
- `aggregate`: `"sum"` (default) | `"avg"` | `"count"` | `"min"` | `"max"` — combines duplicate X values within each series.
- `format`: `"number"` | `"currency"` | `"percent"`.
- 50 aggregated points per series; exceeding returns an explicit error instead of truncating.

ChartCard's props union has three alternatives: inline `data`; `dataRef` + `labelKey`/`valueKey`; or the series-reference shape above. Existing inline and simple-reference specs remain valid.

## Interactivity

Set `interactive: true` on ChartCard to toggle series using legend buttons. Series
references also include a Line/Bar selector: both SVG variants and their shared
axes are rendered on the server, then JavaScript switches existing groups. Inline
and simple-reference charts retain their specified type. Hidden-series choices
survive chart-type changes. Omitting `interactive` or setting it to `false` leaves
the output unchanged.

Set `filterable: true` on DataTable for case-insensitive substring filtering across
all columns. Sorting and Prev/Next pagination use the filtered rows together;
sorting or changing the filter resets to page one. Existing non-filterable tables
retain their shell sorting and pagination behavior.

Rendering and chart geometry remain server-side. Interactions run locally without
model calls, external scripts, or dependencies. Each opt-in component includes a
self-contained, idempotent inline script; user labels stay in escaped DOM values,
never executable JavaScript. Under a restrictive Content Security Policy, authorize
the generated inline scripts with matching script hashes, or add matching nonces
through your embedding pipeline. No nonce is added automatically. If CSP blocks
scripts, the initial server-rendered dashboard remains visible but controls do not
run. The embedding policy must also permit the generated styles.

## Chart exploration controls

On a series-reference ChartCard, set `controls: true` with `dataRef`, `x`, and `y`.
The saved dashboard includes accessible selectors for chart type, X, numeric Y,
series grouping, and aggregation. Controls support categorical, numeric, and date
X columns. Use `dataRef: ["dataset.sales", "dataset.forecast"]` to add a dataset
picker; arrays with multiple entries require `controls: true`. A single-entry
array also works. References are deduplicated across the document. In the controls
renderer, ISO timestamps without a timezone are interpreted as UTC.

Unlike `interactive: true`, which only toggles pre-rendered groups, `controls: true`
embeds the selected datasets and uses a shared, dependency-free SVG renderer in the
browser. Initial server SVG and browser SVG use the same pure function. Changing
selectors makes no model or MCP calls. Legend toggles still work; hidden choices
survive type/value changes and reset when dataset or grouping changes. Dataset
changes preserve compatible field selections and reset missing fields. More than
50 aggregated points per series shows an inline message after a selection change.

The combined escaped UTF-8 dataset JSON is limited to **2 MiB per document**.
Oversized bundles fail before writing a preview, leaving any existing preview
unchanged. Embedded JSON escapes HTML delimiters and Unicode line separators.
The full rows are stored in the HTML file, never returned in the MCP tool response;
anyone receiving that file can inspect the embedded data.

Controls imply legend interactivity and use one inline script per document plus
one non-executable JSON block. A restrictive CSP must authorize the generated
executable script using its hash or a nonce added by the embedding pipeline. No
`eval`/`unsafe-eval`, external library, or network request is needed. Allow the
generated styles as well. With controls absent or false, output is unchanged from
earlier releases and Phase 3a interactivity is preserved.

## Polar & radial charts

All polar charts render deterministic SVG on the server. They add no client-side
JavaScript, libraries, font downloads, or assets. Brand/theme tokens provide the
surfaces, text, semantic tones, and eight-color palette.

- **DonutChart** keeps its existing 2–6 positive-value limit, legend, and default
  geometry. Optional `variant: "pie"` removes the hole; `innerRadiusRatio` is
  ignored for pie. Donut defaults to ratio `0.6`; valid ratios are `0`–`0.9`.
  Neither variant adds center text. Full rings/disks use SVG arc paths.
- **MultiRingDonut** accepts **1–4 rings**, outermost first, each containing
  **2–6 positive segments**. Shared legend mode lists unique segment labels with
  each ring's value; `legendMode: "perRing"` groups legends by ring label. Matching
  labels have the same color, assigned in first-seen order; colors cycle after
  eight unique labels. Missing ring labels display Ring 1, Ring 2, etc. Center text
  is optional. The radial gap is 2% of the outer radius. No callouts are emitted.
- **GaugeChart** requires **min <= value <= max** and **max > min**; min defaults
  to 0. Out-of-range values are errors. `variant: "arc"` is a 180-degree gauge;
  `"circle"` is 360 degrees. Ticks and center value/label default on. Optional
  threshold segments must be non-overlapping ranges inside [min,max]. Their
  arcs show thresholds at full opacity, matching the legend swatches exactly.
  A text-colored (`--dk-text`) outward pointer marks the value without overlays
  or dimming. Gauges without segments retain the neutral track and accent fill.
  A range legend includes labels and numbers so color is not the only signal.
- **RadialProgress** requires **0 <= value <= max**, with positive max defaulting
  to 100. It shows one tone on a neutral track, without ticks or thresholds.
  Unit defaults to `%`; the center displays the raw value plus unit, while max
  controls arc proportion. `tone` is accent, success, warning, or danger.

Large gauge and radial fills use mode-independent `--dk-fill-*` tokens: success
`#CCFF33`, warning `#FF9900`, danger `#FF3333`, neutral `#9A9AA6`, and accent
`var(--dk-accent, #8B5CF6)`. Gauge arcs and legend swatches share these tokens.
Existing semantic foreground/background tokens continue to style text and badges;
the categorical chart/donut palette stays unchanged.

Gauge `format` supports number/currency/percent like the existing components;
units are suffixes, and `format: "percent", unit: "%"` emits one percent sign.
New components default to size 400 (matching the donut's maximum/default display
size); size accepts positive integers up to 600 and remains responsive to its
container. Radial thickness is in the 100-unit SVG viewBox: default 4.4, with
0 < thickness < 44. All SVGs include an accessible title, and legends expose
text labels and values. Schema limits remain strict; defensive empty/zero/single-
slice renderer cases are unit-tested directly, not added to MCP inputs.

Minimal examples:

```json
[
  { "component": "DonutChart", "props": { "variant": "pie", "data": [{ "label": "Direct", "value": 60 }, { "label": "Partner", "value": 40 }] } },
  { "component": "MultiRingDonut", "props": { "rings": [{ "label": "Current", "segments": [{ "label": "Direct", "value": 60 }, { "label": "Partner", "value": 40 }] }, { "label": "Previous", "segments": [{ "label": "Direct", "value": 45 }, { "label": "Partner", "value": 55 }] }], "centerLabel": "Revenue", "centerValue": "$1.2M" } },
  { "component": "GaugeChart", "props": { "value": 83, "max": 100, "unit": "%", "label": "Capacity", "segments": [{ "from": 0, "to": 60, "tone": "success" }, { "from": 60, "to": 85, "tone": "warning" }, { "from": 85, "to": 100, "tone": "danger" }] } },
  { "component": "RadialProgress", "props": { "value": 75, "label": "Quarterly target", "tone": "accent" } }
]
```

## Radar chart

`RadarChart` accepts inline series in this release; it has no `dataRef` binding.
Use 3–8 nonempty axis labels and 1–6 named series. Each series must have exactly
one finite value per axis, in axis order. Values must be non-negative; optional
`min` accepts only `0`. Optional positive `max` must be at least the largest value.
Otherwise the server rounds the observed maximum upward to a 1/2/5 power-of-ten
scale (all-zero data uses 1). Four polygon grid rings remain visible for zero data.

`format` defaults to `number`; `currency` uses USD and `percent` suffixes raw values
with `%`. Tick labels show 0, 25%, 50%, 75%, and 100% of the radial maximum.
`showLegend` and `showAxisValues` default to true. Optional `title` follows the
DonutChart header convention. `size` accepts 120–640, defaults to 400 in the
renderer, and limits responsive display width. Long labels are ellipsized with
full text retained in SVG titles. Series use the existing categorical palette;
the legend reuses donut legend markup. No client-side JavaScript is added.

```json
{
  "component": "RadarChart",
  "props": {
    "title": "Performance",
    "axes": ["Revenue", "Profit", "Growth"],
    "series": [
      { "name": "2026", "values": [85, 72, 90] },
      { "name": "2025", "values": [72, 66, 75] }
    ],
    "max": 100
  }
}
```

## Chart types

New variants use the series-reference shape (`dataRef`, `x`, `y`, optional
`seriesBy` and `aggregate`). Existing inline/simple-reference charts remain
line/bar. The series-reference `type` defaults to `bar`.

| Type | Modifiers / bindings | Point limit | Controls |
| --- | --- | --- | --- |
| `line` | Existing numeric/date series | 50 per series after aggregation | Existing line/bar selector |
| `bar` | `stacked`, `normalized`, `orientation: "horizontal"` | 50 per series after aggregation | Yes; stacked: bar/area, horizontal: bar only |
| `area` | `stacked`, `normalized` | 50 per series after aggregation | Yes; area/line/bar, or bar/area when stacked |
| `combo` | Required numeric `y2` line measure | 50 per bar series and overlay line | Yes; type locked to combo, with a Line Y selector |
| `scatter` | Numeric `x` and `y`, optional `seriesBy`; no aggregation | 200 rows total | No; `controls: true` is rejected |
| `bubble` | Scatter plus required non-negative numeric `sizeKey` | 100 rows total | No; `controls: true` is rejected |

`normalized: true` requires `stacked: true` and non-negative values. It normalizes
per X to 100%, including percent axis ticks; a zero-total column stays zero.
Stacked charts can otherwise show negative values with separate positive/negative
baselines. Segment labels are off by default in MCP previews; use `showLabels: true`
to opt in. `orientation` is valid only for bar; `y2` only for combo; `sizeKey` only
for bubble. Invalid combinations and missing/non-numeric columns return concise
errors. No series is silently truncated. Categorical X is supported by new variants;
numeric/date X retains sorted order. Numeric scatter/bubble rows are never aggregated.

Combo uses the selected aggregation for `y2` across all rows at each X, yielding
one overlay line after the bar series in the legend and palette. Bars and line
share one Y axis. Bubble radii range from 2 to 12 using square-root interpolation
between minimum and maximum size; equal sizes use radius 7.

`interactive: true` enables legend toggles on the new variants. Their type is
fixed, so no selector can create an invalid shape. Existing unmodified interactive
line/bar charts retain their current type switch. New area controls can explore
line/bar/area; existing line/bar control markup remains unchanged. Combo controls
can change either numeric Y measure. Dataset changes retain compatible fields and
reset unavailable fields, including `y2`. The shared pure SVG engine renders the
initial chart on the server and re-renders in the browser with matching geometry.
The existing 2 MiB embedded-dataset guard, escaping, offline behavior, and CSP
requirements still apply.

Minimal examples (replace `sales` with an inspected dataset name or file path):

```json
[
  { "component": "ChartCard", "props": { "type": "area", "dataRef": "sales", "x": "date", "y": "revenue", "seriesBy": "country" } },
  { "component": "ChartCard", "props": { "type": "bar", "stacked": true, "dataRef": "sales", "x": "date", "y": "revenue", "seriesBy": "country" } },
  { "component": "ChartCard", "props": { "type": "bar", "orientation": "horizontal", "dataRef": "sales", "x": "country", "y": "revenue" } },
  { "component": "ChartCard", "props": { "type": "combo", "dataRef": "sales", "x": "date", "y": "revenue", "y2": "profit" } },
  { "component": "ChartCard", "props": { "type": "scatter", "dataRef": "sales", "x": "spend", "y": "revenue", "seriesBy": "country" } },
  { "component": "ChartCard", "props": { "type": "bubble", "dataRef": "sales", "x": "spend", "y": "revenue", "sizeKey": "customers" } }
]
```

MetricCard also accepts `sparkline` (2–64 finite numbers) and optional
`sparklineTone: "accent" | "success" | "danger"` (accent by default). It renders
a small, decorative SVG with no axes. Omitting the sparkline preserves existing
card HTML and layout:

```json
{ "component": "MetricCard", "props": { "label": "Revenue", "value": 338000, "format": "currency", "sparkline": [248000, 264000, 281000, 275000, 312000, 338000], "sparklineTone": "success" } }
```

## Quick Start (Claude Desktop)

Add the following to your `%APPDATA%\Claude\claude_desktop_config.json` (Windows) or `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS).

No cloning or installation required—the server is fetched automatically via `npx`.

```json
{
  "mcpServers": {
    "dashm4tic": {
      "command": "npx",
      "args": [
        "-y",
        "@m4tic/mcp-server@0.5.0"
      ]
    }
  }
}
```

Restart Claude Desktop, and the DashM4tic tools will be available.

*(Note: `dashm4tic` is just the display key in Claude's config — any name works. By default, the server looks for brand configs in your local `examples/brand-configs/` folder. If you are using it via `npx`, it will gracefully fall back to the default light or dark theme if custom brand files are not found).*

Revenue fixtures load first from `examples/fixtures/revenue.json` relative to
the client's working directory, then from the server package's bundled
`dist/fixtures/revenue.json`. Bundled fixture use is logged to stderr. If neither
file exists, unresolved named references return a dataset error. An existing empty
dataset still renders the table's empty state.

## Theme & Branding

Agents can request a specific theme mode without needing a custom brand file. Pass `"mode": "dark"` to the `render_preview` or `validate_spec` tools to switch the entire dashboard to a dark palette.

If you supply a custom brand file path in `brandId`, the `mode` inside that file will always take precedence over the requested runtime mode.

## Features

- **Brand Enforcement:** Injects brand tokens via CSS variables at render time. Zero hard-coded hex codes.
- **Light/Dark Mode:** Supports full brand inheritance. Pass just `"mode": "dark"` and the server builds a coherent dark theme.
- **Zod Validation:** Rejects malformed specs before they hit the UI.
- **Local Dataset Ingestion:** Inspect JSON, CSV, and XLSX files server-side via `inspect_dataset`; agents work with compact column summaries instead of raw rows.
- **Token-Efficient Previews:** `render_preview` writes the HTML to disk and returns only the saved path — the full document never enters the model's context.
- **Multi-Series Charts:** Group by `seriesBy`, aggregate with `sum`/`avg`/`count`/`min`/`max`, render multi-line or grouped-bar charts with a responsive legend.
- **Interactive Legends & Chart Type Toggle:** Opt-in `interactive: true` on ChartCard lets users hide/show series and switch line ↔ bar without extra model calls.
- **Exploration Controls & Dataset Picker:** Opt-in `controls: true` adds browser-side selectors for chart type, X, Y, seriesBy, aggregate, and (with array `dataRef`) dataset switching.
- **Client-side Table Tools:** Pass `pageSize` for pagination and `filterable: true` for cross-column filtering, working together with sorting.
- **Token Budgets:** Each component declares its max allowed token cost.

## Layout & Pagination defaults

The HTML shell fills the browser viewport. DashboardGrid automatically packs children into 12 columns. When there is more than one row, a first row containing only metrics fits its content; every other row shares the remaining height. A single row fills the available height. Metric spans above 4 are clamped to 4. On desktop, metric cards stop growing at 180px and table cards at 700px. Tables scroll internally; charts retain readable labels with internal scrolling when space is tight. On mobile, cards stack and height caps are removed.

Agents can omit `height` and `rows`. Explicit `rows` overrides the automatic tracks; legacy `height` values are shrinkable desktop size preferences.

**DataTable Pagination:** If a DataTable spec includes a `pageSize` prop that is less than the total rows, the renderer automatically generates lightweight inline JavaScript to power working Prev/Next controls. Single-page tables (where `pageSize` ≥ total rows) omit the controls entirely. Number and currency columns default to right alignment; explicit alignment still wins. Trend values are optional. A flat metric trend without a value displays `■ Flat`; a supplied value, including zero, displays its percentage.

## Built by [M4TIC](https://www.m4tic.tech)
We build intelligent systems, AI agents, and workflow automations. If you need to connect your company's design system to the agent stack, [get in touch](https://www.m4tic.tech/contact/).
