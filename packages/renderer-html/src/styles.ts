// Phase 0: visual baseline for 0.6.0; layout and opt-in interaction rules are retained.
export const stylesheet = `
*, *::before, *::after {
  box-sizing: border-box;
}

html, body { margin: 0; padding: 0; min-height: 100%; }

/* The mode-specific :root color-scheme is supplied by designTokens(). */
:where(:root, body, .te-dashboard--fixed, .dk-chart-scroll, .dk-table-scroll,
  .dk-metric, .dk-donut-content, .dk-leaderboard-list, .dk-progress) {
  scrollbar-width: thin;
  scrollbar-color: var(--brand-color-border, var(--dk-border, #DCDCE3)) transparent;
}

:where(:root, body, .te-dashboard--fixed, .dk-chart-scroll, .dk-table-scroll,
  .dk-metric, .dk-donut-content, .dk-leaderboard-list, .dk-progress)::-webkit-scrollbar {
  width: 8px;
  height: 8px;
}

:where(:root, body, .te-dashboard--fixed, .dk-chart-scroll, .dk-table-scroll,
  .dk-metric, .dk-donut-content, .dk-leaderboard-list, .dk-progress)::-webkit-scrollbar-track,
:where(:root, body, .te-dashboard--fixed, .dk-chart-scroll, .dk-table-scroll,
  .dk-metric, .dk-donut-content, .dk-leaderboard-list, .dk-progress)::-webkit-scrollbar-corner {
  background: transparent;
}

:where(:root, body, .te-dashboard--fixed, .dk-chart-scroll, .dk-table-scroll,
  .dk-metric, .dk-donut-content, .dk-leaderboard-list, .dk-progress)::-webkit-scrollbar-thumb {
  background: var(--brand-color-border, var(--dk-border, #DCDCE3));
  border-radius: 4px;
}

:where(:root, body, .te-dashboard--fixed, .dk-chart-scroll, .dk-table-scroll,
  .dk-metric, .dk-donut-content, .dk-leaderboard-list, .dk-progress)::-webkit-scrollbar-thumb:hover {
  background: var(--brand-color-muted, var(--dk-text-muted, #686873));
}

body {
  overflow-x: hidden;
  overflow-y: auto;
  background-color: var(--dk-bg);
  color: var(--dk-text);
  font-family: var(--dk-font-body);
  -webkit-font-smoothing: antialiased;
}

.dk-grid {
  display: flex;
  flex-direction: column;
  gap: var(--dk-space-md);
  width: 100%;
  min-width: 0;
  min-height: 0;
  height: auto;
}

.dk-shell { overflow: visible; min-height: 100vh; min-height: 100dvh; }
.dk-shell > .dk-item { margin: 0 var(--dk-space-lg); }
.dk-shell > .dk-item:first-child { margin-top: var(--dk-space-lg); }
.dk-shell > .dk-item:last-child { margin-bottom: calc(var(--dk-space-lg) + env(safe-area-inset-bottom, 0px)); }

.dk-item {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  flex: 0 0 auto;
}

.dk-item-panel { flex: 0 0 auto; }

.te-dashboard {
  display: grid;
  grid-template-rows: max-content;
  align-content: start;
  min-height: 100vh;
  min-height: 100dvh;
  min-width: 0;
  height: auto;
  padding: var(--dk-space-lg);
  padding-bottom: calc(var(--dk-space-lg) + env(safe-area-inset-bottom, 0px));
}

.te-dashboard--fixed {
  height: var(--dk-grid-height);
  min-height: 0;
  overflow: auto;
}

.dk-grid-container {
  align-content: start;
  min-width: 0;
  min-height: 0;
  height: auto;
  grid-auto-rows: minmax(min-content, auto);
  overflow: visible;
}

.te-dashboard--fixed > .dk-grid-container { grid-auto-rows: minmax(0, 1fr); }

.dk-grid-item-metric { align-self: start; }

.dk-grid-item > .dk-card, .dk-item > .dk-card {
  flex: 1 1 auto;
}

.dk-grid-item > .dk-metric, .dk-item > .dk-metric {
  flex: 0 1 auto;
  align-self: start;
  width: 100%;
}

.dk-card {
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: var(--dk-surface);
  border: 1px solid var(--dk-border);
  border-radius: var(--dk-radius-md);
  box-shadow: var(--brand-shadow-md, var(--dk-shadow));
  overflow: visible;
  transition: box-shadow 0.2s ease;
}

.dk-grid-container > * {
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.dk-card:hover {
  box-shadow: var(--brand-shadow-lg, var(--dk-shadow-hover));
}

.dk-table-wrapper {
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.dk-table-scroll {
  border-radius: inherit;
  flex: 1 1 auto;
  min-height: 0;
  overflow-x: auto;
  overflow-y: auto;
}

.dk-table {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
}

.dk-th {
  padding: var(--dk-space-sm) var(--dk-space-md);
  position: sticky;
  top: 0;
  background-color: var(--dk-surface-alt);
  z-index: 10;
  box-shadow: inset 0 -1px 0 var(--dk-border);
  color: var(--dk-text-muted);
  font-family: var(--dk-font-heading);
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.dk-th[data-sortable="true"] {
  cursor: pointer;
  user-select: none;
}

.dk-th[data-sortable="true"]:hover {
  color: var(--dk-text);
}

.dk-th[data-sortable="true"]:focus-visible {
  outline: 2px solid var(--dk-accent);
  outline-offset: -2px;
  box-shadow: inset 0 0 0 4px var(--dk-focus-ring);
}

.dk-th[aria-sort="ascending"]::after { content: " ▲"; }
.dk-th[aria-sort="descending"]::after { content: " ▼"; }

.dk-td {
  padding: var(--dk-space-sm) var(--dk-space-md);
  border-bottom: 1px solid var(--dk-border);
  font-family: var(--dk-font-body);
  font-size: 0.875rem;
}

.dk-table tbody tr {
  transition: background-color 0.15s ease;
}

.dk-table tbody tr:hover {
  background-color: var(--dk-surface-hover);
}

.dk-text-left { text-align: left; }
.dk-text-right { text-align: right; font-variant-numeric: tabular-nums; }
.dk-text-center { text-align: center; }

.dk-pagination {
  flex-shrink: 0;
  margin-top: auto;
  display: flex;
  gap: var(--dk-space-sm);
  padding: var(--dk-space-sm) var(--dk-space-md);
  align-items: center;
  justify-content: flex-end;
  color: var(--dk-text-muted);
  font-family: var(--dk-font-body);
  font-size: 0.75rem;
}

.dk-pagination-button {
  border: 1px solid var(--dk-border);
  background: var(--dk-surface);
  border-radius: var(--dk-radius-sm);
  padding: 6px 10px;
  color: var(--dk-text);
  font: inherit;
  font-family: var(--dk-font-heading);
  cursor: pointer;
}

.dk-pagination-button:enabled:hover { background: var(--dk-surface-hover); }
.dk-pagination-button:focus-visible { outline: 2px solid var(--dk-accent); outline-offset: 2px; box-shadow: 0 0 0 4px var(--dk-focus-ring); }

.dk-pagination-button:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.dk-empty {
  align-items: center;
  padding: var(--dk-space-lg);
  text-align: center;
  color: var(--dk-text-muted);
  font-family: var(--dk-font-body);
  font-size: 0.875rem;
}

.dk-empty-icon {
  margin-bottom: var(--dk-space-sm);
}

.dk-metric {
  padding: var(--dk-space-md);
  display: flex;
  flex-direction: column;
  gap: var(--dk-space-sm);
  overflow: auto;
  /* A lower inset leaves room for a future sparkline; no sparkline is rendered. */
  padding-bottom: calc(var(--dk-space-md) + var(--dk-space-sm));
}

.dk-metric-label {
  font-size: 0.875rem;
  color: var(--dk-text-muted);
  font-family: var(--dk-font-heading);
  font-weight: 500;
}

.dk-metric-value {
  font-size: 2rem;
  font-weight: 700;
  color: var(--dk-text);
  font-family: var(--dk-font-heading);
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
}

.dk-trend {
  display: flex;
  gap: var(--dk-space-xs);
  align-items: center;
  font-size: 0.875rem;
  font-weight: 600;
  font-family: var(--dk-font-body);
}

.dk-trend-up { color: var(--dk-success-fg); }
.dk-trend-down { color: var(--dk-danger-fg); }
.dk-trend-flat { color: var(--dk-neutral-fg); }

.dk-metric-comparison {
  font-size: 0.75rem;
  color: var(--dk-text-muted);
  font-family: var(--dk-font-body);
}

.dk-chart {
  display: flex;
  flex-direction: column;
  padding: var(--dk-space-md);
}

.dk-chart-title {
  margin-bottom: var(--dk-space-sm);
  color: var(--dk-text-muted);
  font-family: var(--dk-font-heading);
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.dk-chart-body {
  min-width: 0;
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.dk-chart-scroll {
  width: 100%;
  max-width: 100%;
  min-width: 0;
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow-x: auto;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}

.dk-chart-svg {
  display: block;
  flex: 1 0 auto;
  min-height: 200px;
  min-width: 100%;
}

.dk-chart-grid {
  stroke: var(--dk-border);
  stroke-width: 1;
}

.dk-chart-label {
  fill: var(--dk-text-muted);
  font-family: var(--dk-font-body);
  font-size: 11px;
}

.dk-chart-data-label { fill: var(--dk-text); font-family: var(--dk-font-body); }
.dk-donut-track { fill: var(--dk-border); }
.dk-donut-segment { fill: var(--dk-donut-color, var(--dk-accent)); }

.dk-chart-x-label-rotated {
  transform-box: view-box;
  transform: rotate(45deg);
}

.dk-chart-bar, .dk-chart-point { fill: var(--dk-accent); }
.dk-chart-bar { transition: opacity 0.2s ease; }
.dk-chart-bar:hover { opacity: 0.8; }

.dk-chart-line {
  stroke: var(--dk-accent);
  vector-effect: non-scaling-stroke;
}

/* The shared categorical palette cycles after eight series. */
.dk-chart-series-0 { --dk-chart-series-color: var(--dk-series-0); }
.dk-chart-series-1 { --dk-chart-series-color: var(--dk-series-1); }
.dk-chart-series-2 { --dk-chart-series-color: var(--dk-series-2); }
.dk-chart-series-3 { --dk-chart-series-color: var(--dk-series-3); }
.dk-chart-series-4 { --dk-chart-series-color: var(--dk-series-4); }
.dk-chart-series-5 { --dk-chart-series-color: var(--dk-series-5); }
.dk-chart-series-6 { --dk-chart-series-color: var(--dk-series-6); }
.dk-chart-series-7 { --dk-chart-series-color: var(--dk-series-7); }
/* One series follows the brand accent; multiple series use categorical colors. */
.dk-chart:not(:has(.dk-chart-series-1)) .dk-chart-series-0 { --dk-chart-series-color: var(--dk-accent); }
.dk-chart-series-line { stroke: var(--dk-chart-series-color, var(--dk-accent)); }
.dk-chart-series-point, .dk-chart-series-bar { fill: var(--dk-chart-series-color, var(--dk-accent)); }

.dk-chart-legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  flex: 0 0 auto;
  min-width: 0;
  max-width: 100%;
  gap: var(--dk-space-sm) var(--dk-space-md);
  list-style: none;
  margin: var(--dk-space-md) 0 0;
  padding: 0;
  color: var(--dk-text);
  font-family: var(--dk-font-body);
  font-size: 0.75rem;
}

.dk-chart-legend-item { display: flex; align-items: center; min-width: 0; max-width: 100%; gap: var(--dk-space-xs); }
.dk-chart-legend-label { min-width: 0; overflow-wrap: anywhere; }
.dk-chart-legend-swatch {
  flex: 0 0 10px;
  height: 10px;
  border-radius: var(--dk-radius-sm);
  background: var(--dk-chart-series-color, var(--dk-accent));
}

.dk-donut-card {
  padding: var(--dk-space-md);
  overflow: hidden;
  container-type: inline-size;
}

.dk-donut-content {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  overflow: auto;
}

.dk-donut {
  aspect-ratio: 1 / 1;
  width: 100%;
  min-width: 200px;
  min-height: 200px;
  max-width: 400px;
  max-height: 400px;
  margin: 0 auto;
}

.dk-donut > svg { display: block; width: 100%; height: 100%; }

/* Donuts share the first six categorical colors with charts. */
.dk-donut-color-0 { --dk-donut-color: var(--dk-series-0); }
.dk-donut-color-1 { --dk-donut-color: var(--dk-series-1); }
.dk-donut-color-2 { --dk-donut-color: var(--dk-series-2); }
.dk-donut-color-3 { --dk-donut-color: var(--dk-series-3); }
.dk-donut-color-4 { --dk-donut-color: var(--dk-series-4); }
.dk-donut-color-5 { --dk-donut-color: var(--dk-series-5); }

.dk-donut-legend {
  list-style: none;
  margin: var(--dk-space-md) 0 0;
  padding: 0;
  font-family: var(--dk-font-body);
  font-size: 0.75rem;
}

.dk-donut-legend-item {
  display: flex;
  align-items: center;
  gap: var(--dk-space-sm);
  padding: var(--dk-space-xs) 0;
}

.dk-donut-swatch {
  flex: 0 0 10px;
  height: 10px;
  border-radius: var(--dk-radius-sm);
  background: var(--dk-donut-color, var(--dk-accent));
}

.dk-donut-legend-label, .dk-leaderboard-label {
  flex: 1 1 0;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dk-donut-legend-value, .dk-leaderboard-value {
  flex: 0 1 auto;
  min-width: 0;
  max-width: 60%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.dk-leaderboard {
  /* Ideal minima yield to a smaller grid cell instead of forcing horizontal overflow. */
  min-width: min(250px, 100%);
  min-height: min(200px, 100%);
  max-height: 600px;
  padding: var(--dk-space-md);
  overflow: hidden;
  font-family: var(--dk-font-body);
  font-size: 0.875rem;
}

.dk-leaderboard-list {
  list-style: none;
  margin: 0;
  padding: 0;
  min-width: 0;
  min-height: 0;
  flex: 1 1 auto;
  overflow-y: auto;
  overflow-x: hidden;
}

.dk-leaderboard-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--dk-space-xs);
  padding: var(--dk-space-sm) 0;
  border-bottom: 1px solid var(--dk-border);
}

.dk-leaderboard-rank { flex: 0 0 1.25em; color: var(--dk-text-muted); }
.dk-leaderboard-value { font-size: 0.75rem; }
.dk-leaderboard-trend { flex: 0 0 auto; }

.dk-progress {
  min-width: min(200px, 100%);
  min-height: 60px;
  max-height: 100px;
  gap: var(--dk-space-sm);
  padding: var(--dk-space-md);
  overflow: auto;
  font-family: var(--dk-font-body);
}

.dk-progress-label-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px var(--dk-space-sm);
  min-width: 0;
  line-height: 1.2;
}

.dk-progress-label { min-width: 0; overflow-wrap: anywhere; font-family: var(--dk-font-heading); font-size: 0.875rem; font-weight: 500; }
.dk-progress-value { max-width: 100%; margin-left: auto; text-align: right; overflow-wrap: anywhere; font-size: 0.75rem; font-variant-numeric: tabular-nums; }

.dk-progress-track {
  flex-shrink: 0;
  height: 8px;
  background: var(--dk-border);
  border-radius: var(--dk-radius-sm);
  overflow: hidden;
}

.dk-progress-fill { height: 100%; background: var(--dk-accent); transition: width 0.3s ease; }

.dk-icon { display: inline-block; width: 1em; height: 1em; fill: currentColor; vertical-align: middle; }

/* A cell narrower than the ideal 200px minimum still gets a square, contained ring. */
@container (max-width: 199px) {
  .dk-donut { min-width: 0; min-height: 0; }
}

@media (min-width: 768px) {
  .dk-metric { max-height: 180px; }
  .dk-table-wrapper { max-height: 700px; }
  .dk-table-scroll { max-height: var(--dk-table-max-height, none); }
  @container (min-width: 350px) {
    .dk-donut-with-legend {
      display: grid;
      grid-template-columns: 200px minmax(0, 1fr);
      align-content: start;
      align-items: center;
      gap: var(--dk-space-md);
    }
    .dk-donut-with-legend .dk-donut-legend { margin: 0; }
  }
}

@media (max-width: 767px) {
  .dk-grid { flex: 0 0 auto; }
  .dk-shell { overflow: visible; }
  .dk-item-panel { flex: 0 0 auto; min-height: 0; }
  .dk-grid-container {
    flex: 0 0 auto;
    min-height: 0;
    grid-template-columns: 1fr !important;
    grid-template-rows: none !important;
    grid-auto-rows: minmax(min-content, auto);
    overflow: visible;
  }
  .dk-grid-container > * {
    height: auto;
    grid-column: span 1 !important;
  }
  .dk-grid-item > .dk-card, .dk-item > .dk-card { flex: 0 1 auto; }
  .dk-card, .dk-table-scroll { max-height: none; }
  .dk-table-scroll { flex: 0 1 auto; }
  .dk-chart-body { flex: 0 0 auto; height: var(--dk-chart-height, 400px); }
  .dk-donut-content, .dk-leaderboard-list { flex: 0 1 auto; }
  .dk-donut { max-width: 100%; max-height: none; }
  .dk-leaderboard { min-height: 200px; max-height: none; }
}

@media (prefers-reduced-motion: reduce) {
  .dk-card, .dk-table tbody tr, .dk-chart-bar, .dk-progress-fill { transition: none; }
}
`;

// Included by the shell only when a component opts in, preserving legacy document bytes.
export const interactiveStylesheet = `
[data-dk-chart-interactive] [hidden] { display: none !important; }
.dk-legend-toggle {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  gap: var(--dk-space-xs);
  padding: 6px 10px;
  border: 1px solid var(--dk-border);
  border-radius: var(--dk-radius-sm);
  background: var(--dk-surface);
  color: var(--dk-text);
  font: inherit;
  font-family: var(--dk-font-heading);
  text-align: left;
  cursor: pointer;
}
.dk-legend-toggle[aria-pressed="true"] { background: color-mix(in srgb, var(--dk-accent-soft) 16%, var(--dk-surface)); border-color: var(--dk-accent-soft); }
.dk-legend-toggle[aria-pressed="false"] { background: var(--dk-neutral-bg); color: var(--dk-neutral-fg); text-decoration: line-through; }
.dk-legend-toggle:hover { border-color: var(--dk-accent); }
.dk-chart-type-control { display: flex; align-items: center; gap: var(--dk-space-sm); margin-bottom: var(--dk-space-sm); color: var(--dk-text-muted); font-family: var(--dk-font-heading); font-size: 0.75rem; }
.dk-chart-type-toggle, .dk-table-filter {
  min-width: 0;
  max-width: 100%;
  padding: 6px 10px;
  border: 1px solid var(--dk-border);
  border-radius: var(--dk-radius-sm);
  background: var(--dk-surface);
  color: var(--dk-text);
  font-family: var(--dk-font-body);
  font-size: 0.875rem;
}
.dk-table-filter { flex-shrink: 0; margin: var(--dk-space-sm) var(--dk-space-md); }
.dk-table-filter::placeholder { color: var(--dk-text-muted); }
.dk-legend-toggle:focus-visible, .dk-chart-type-toggle:focus-visible, .dk-table-filter:focus-visible { outline: 2px solid var(--dk-accent); outline-offset: 2px; box-shadow: 0 0 0 4px var(--dk-focus-ring); }
`;

export const controlsStylesheet = `
.dk-controls { display: flex; flex-wrap: wrap; gap: var(--dk-space-sm); margin-bottom: var(--dk-space-md); }
.dk-controls label { display: flex; flex-direction: column; min-width: 0; max-width: 100%; gap: var(--dk-space-xs); color: var(--dk-text-muted); font-family: var(--dk-font-heading); font-size: 0.75rem; }
.dk-controls select { min-width: 0; max-width: 100%; padding: 6px 10px; border: 1px solid var(--dk-border); border-radius: var(--dk-radius-sm); background: var(--dk-surface); color: var(--dk-text); font-family: var(--dk-font-body); }
.dk-controls select:focus-visible { outline: 2px solid var(--dk-accent); outline-offset: 2px; box-shadow: 0 0 0 4px var(--dk-focus-ring); }
.dk-chart-too-many { margin: 0; padding: var(--dk-space-md); color: var(--dk-text-muted); font-family: var(--dk-font-body); font-size: 0.875rem; }
`;

// Added only for new variants, preserving released documents when modifiers are absent.
export const cartesianStylesheet = `
.dk-chart-area { fill: var(--dk-chart-series-color, var(--dk-accent)); fill-opacity: var(--dk-area-opacity, 0.18); stroke: none; }
.dk-chart-scatter, .dk-chart-bubble { fill-opacity: 0.75; stroke: var(--dk-surface); stroke-width: 1; }
.dk-cartesian .dk-chart-data-label { font-size: 10px; }
`;

export const sparklineStylesheet = `
.dk-metric:has(.dk-sparkline) { max-height: none; }
.dk-sparkline { display: block; width: 100%; height: 28px; flex: 0 0 28px; margin-top: auto; color: var(--dk-accent); overflow: visible; }
.dk-sparkline-success { color: var(--dk-success-fg); }
.dk-sparkline-danger { color: var(--dk-danger-fg); }
`;

// Emitted only for new polar components; existing document styles stay byte-identical.
export const polarStylesheet = `
.dk-multi-ring, .dk-gauge, .dk-radial-progress { padding: var(--dk-space-md); gap: var(--dk-space-sm); }
.dk-polar-plot { width: 100%; max-width: var(--dk-polar-size, 400px); align-self: center; margin: 0 auto; }
.dk-polar-plot > svg { display: block; width: 100%; height: auto; }
.dk-polar-track { fill: var(--dk-border); }
.dk-polar-segment { fill: var(--dk-chart-series-color, var(--dk-accent)); }
.dk-multi-ring .dk-donut-swatch { background: var(--dk-chart-series-color, var(--dk-accent)); }
.dk-polar-tone-accent { --dk-polar-tone: var(--dk-fill-accent); }
.dk-polar-tone-success { --dk-polar-tone: var(--dk-fill-success); }
.dk-polar-tone-warning { --dk-polar-tone: var(--dk-fill-warning); }
.dk-polar-tone-danger { --dk-polar-tone: var(--dk-fill-danger); }
.dk-polar-tone-neutral { --dk-polar-tone: var(--dk-fill-neutral); }
.dk-polar-fill { fill: var(--dk-polar-tone, var(--dk-fill-accent)); }
.dk-gauge-marker { fill: var(--dk-text); }
.dk-polar-legend .dk-donut-swatch { background: var(--dk-polar-tone, var(--dk-fill-accent)); }
.dk-polar-legend-copy { display: flex; flex-direction: column; flex: 1 1 auto; min-width: 0; }
.dk-polar-ring-hints { color: var(--dk-text-muted); font-family: var(--dk-font-body); font-size: 0.75rem; overflow-wrap: anywhere; }
.dk-polar-ring-legend > .dk-chart-title { margin: var(--dk-space-md) 0 0; }
.dk-radial-label { fill: var(--dk-text-muted); font-family: var(--dk-font-body); font-size: 4px; }
.dk-radial-value { fill: var(--dk-text); font-family: var(--dk-font-heading); font-size: 8px; font-weight: 600; font-variant-numeric: tabular-nums; }
.dk-gauge .dk-radial-label { font-size: 10px; }
.dk-gauge .dk-radial-value { font-size: 22px; }
.dk-polar-tick { stroke: var(--dk-text-muted); stroke-width: 1; }
.dk-polar-tick-label { fill: var(--dk-text-muted); font-family: var(--dk-font-body); font-size: 7px; }
`;

// Radar styles are appended only when a RadarChart is rendered.
export const radarStylesheet = `
.dk-radar-card { padding: var(--dk-space-md); gap: var(--dk-space-sm); }
.dk-radar-content { display: flex; flex-wrap: wrap; align-items: center; gap: var(--dk-space-md); min-width: 0; }
.dk-radar-plot { flex: 1 1 min(var(--dk-radar-size, 400px), 280px); width: 100%; max-width: var(--dk-radar-size, 400px); min-width: 0; margin: 0 auto; }
.dk-radar { width: 100%; height: auto; display: block; }
.dk-radar-grid line, .dk-radar-grid polygon { stroke: var(--dk-border, #DCDCE3); fill: none; stroke-width: 1; }
.dk-radar-axis-label { fill: var(--dk-text-muted, #686873); font-family: var(--dk-font-body, sans-serif); font-size: 11px; }
.dk-radar-series { fill: var(--dk-chart-series-color, var(--dk-accent)); fill-opacity: 0.2; stroke: var(--dk-chart-series-color, var(--dk-accent)); stroke-width: 2; }
.dk-radar-point { fill: var(--dk-chart-series-color, var(--dk-accent)); }
.dk-radar-tick-label { fill: var(--dk-text-muted); font-family: var(--dk-font-body, sans-serif); font-size: var(--dk-radar-tick-size, 10px); }
.dk-radar-content > .dk-donut-legend { flex: 1 1 140px; min-width: 0; margin: 0; }
.dk-radar-card .dk-donut-swatch { background: var(--dk-chart-series-color, var(--dk-accent)); }
`;
