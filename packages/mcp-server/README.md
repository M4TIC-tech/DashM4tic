# Token-Efficient MCP

**Cut your AI agent's token bill by ~92% on repetitive UI generation while guaranteeing brand consistency and schema validation.**

Agents are great at logic, but terrible at writing HTML/CSS from scratch. Every time you ask an agent to "build a dashboard", it burns thousands of tokens writing boilerplate `<table>` markup, guessing hex codes, and inventing CSS layouts. 

`Token-Efficient MCP` is a Model Context Protocol (MCP) server that gives agents a declarative UI language. Instead of generating code, the agent outputs a tiny JSON spec. The kit validates it against Zod schemas and renders pixel-perfect, responsive, brand-compliant HTML.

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

- **`DataTable`** — Sortable, paginated table with sticky headers and empty state.
- **`MetricCard`** — KPI card with trend indicators (up/down/flat).
- **`ChartCard`** — Inline SVG bar/line charts with deterministic sorting and axis scaling.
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

## Interactivity

Set `interactive: true` on ChartCard to toggle series using legend buttons. Series
references also include a Line/Bar selector: both SVG variants and their shared
axes are rendered on the server, then JavaScript switches existing groups. Inline
and simple-reference charts retain their specified type. Hidden-series choices
survive chart-type changes. Omitting `interactive` or setting it to `false` keeps
the previous HTML unchanged.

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
generated styles as well. With controls absent or false, 0.4.0 HTML and Phase 3a
interactivity remain unchanged.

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
    "token-efficient-mcp": {
      "command": "npx",
      "args": [
        "-y",
        "@m4tic/mcp-server@0.1.3"
      ]
    }
  }
}
```

Restart Claude Desktop, and the dashboard-kit tools will be available.

*(Note: By default, the server looks for brand configs in your local `examples/brand-configs/` folder. If you are using it via `npx`, it will gracefully fall back to the default light or dark theme if custom brand files are not found).*

Revenue fixtures load first from `examples/fixtures/revenue.json` relative to
the client's working directory, then from the server package's bundled
`dist/fixtures/revenue.json`. Bundled fixture use is logged to stderr. If neither
file exists, unresolved named references return a dataset error. An existing empty
dataset still renders the table's empty state.

## Layout defaults

The HTML shell fills the browser viewport. DashboardGrid automatically packs
children into 12 columns. When there is more than one row, a first row containing
only metrics fits its content; every other row shares the remaining height. A
single row fills the available height. Metric spans above 4 are clamped to 4.
On desktop, metric cards stop growing at 180px and table cards at 700px. Tables
scroll internally; charts retain readable labels with internal scrolling when
space is tight. On mobile, cards stack and height caps are removed.

Agents can omit `height` and `rows`. Explicit `rows` overrides the automatic
tracks; legacy `height` values are shrinkable desktop size preferences.
Number and currency columns default to right alignment; explicit alignment still
wins. Trend values are optional. A flat metric trend without a value displays
`■ Flat`; a supplied value, including zero, displays its percentage.

## Features
- **Brand Enforcement:** Injects brand tokens via CSS variables at render time. Zero hard-coded hex codes.
- **Light/Dark Mode:** Supports full brand inheritance. Pass just `"mode": "dark"` and the server builds a coherent dark theme.
- **Zod Validation:** Rejects malformed specs before they hit the UI.
- **Token Budgets:** Each component declares its max allowed token cost.

## Built by [M4TIC](https://www.m4tic.tech)
We build intelligent systems, AI agents, and workflow automations. If you need to connect your company's design system to the agent stack, [get in touch](https://www.m4tic.tech/contact/).
