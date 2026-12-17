import {
  DataTableSpec,
  MetricCardSpec,
  ChartCardSpec,
  DashboardGridSpec,
  DonutChartSpec,
  LeaderboardSpec,
  ProgressBarSpec,
  MultiRingDonutSpec,
  GaugeChartSpec,
  RadialProgressSpec,
  RadarChartSpec,
  validateSpec,
  type BrandConfig,
} from "@m4tic/core";
import { resolveDataRef } from "./data-ref.js";
import { renderDataTable } from "./data-table.js";
import { escapeHtml } from "./html.js";
import { renderMetricCard } from "./metric-card.js";
import { renderChartCard } from "./chart-card.js";
import { isSeriesReference, resolveChartSeries } from "./chart-series.js";
import { renderDashboardGrid } from "./dashboard-grid.js";
import { renderDonutChart } from "./donut-chart.js";
import { renderLeaderboard } from "./leaderboard.js";
import { renderProgressBar } from "./progress-bar.js";
import { managedSortingScript, sortingScript } from "./scripts.js";
import { cartesianStylesheet, sparklineStylesheet, controlsStylesheet, interactiveStylesheet, stylesheet } from "./styles.js";
import { prepareControlDatasets } from "./chart-controls.js";
import { chartControlsClientScript } from "./chart-controls-client.js";
import { designTokens, semanticFillTokens } from "./design-tokens.js";
import { dkIsCartesian } from "./chart-cartesian-types.js";
import { renderMultiRingDonut } from "./multi-ring-donut.js";
import { renderGaugeChart } from "./gauge-chart.js";
import { renderRadialProgress } from "./radial-progress.js";
import { polarStylesheet } from "./styles.js";
import { renderRadarChart } from "./radar-chart.js";
import { radarStylesheet } from "./styles.js";

function cssKey(value: string): string {
  return escapeHtml(
    value.replace(/[^a-zA-Z0-9_-]/gu, (character) =>
      `\\${character.codePointAt(0)!.toString(16)} `,
    ),
  );
}

function cssValue(value: string): string {
  return escapeHtml(
    value.replace(/[<>&"'\\;{}\u0000-\u001f\u007f]/gu, (character) =>
      `\\${character.codePointAt(0)!.toString(16)} `,
    ),
  );
}

function fontValue(value: string): string {
  const fontList =
    value.startsWith('"') && value.endsWith('"') ? value.slice(1, -1) : value;
  const escaped = escapeHtml(
    fontList.replace(/[<>&;{}\u0000-\u001f\u007f]/gu, (character) =>
      `\\${character.codePointAt(0)!.toString(16)} `,
    ),
  );

  // Quotes delimit individual CSS font names inside a style block.
  return escaped.replace(/&quot;/g, '"');
}

export function renderShell(
  specs: unknown[],
  brand: BrandConfig,
  fixtures: Record<string, unknown[]>,
): string {
  const validation = validateSpec(specs, brand);

  if (!validation.ok) {
    return `<!doctype html><html><body><pre>${escapeHtml(validation.errors.join("\n"))}</pre></body></html>`;
  }
  const controlData = prepareControlDatasets(specs, fixtures);

  const variables = [
    ...Object.entries(brand.colors ?? {}).flatMap(
      ([key, value]) => value === undefined
        ? []
        : [`--brand-color-${cssKey(key)}:${cssValue(value)};`],
    ),
    ...Object.entries(brand.fonts ?? {}).flatMap(
      ([key, value]) => value === undefined
        ? []
        : [`--brand-font-${cssKey(key)}:${fontValue(value)};`],
    ),
    ...Object.entries(brand.spacing ?? {}).map(
      ([key, value]) => `--brand-space-${cssKey(key)}:${cssValue(value)};`,
    ),
    ...Object.entries(brand.radius ?? {}).map(
      ([key, value]) => `--brand-radius-${cssKey(key)}:${cssValue(value)};`,
    ),
    ...Object.entries(brand.shadows ?? {}).map(
      ([key, value]) => `--brand-shadow-${cssKey(key)}:${cssValue(value)};`,
    ),
  ].join("");
  const styles = `:root{${variables}}${designTokens(brand.mode)}${stylesheet}`;
  let hasInteractiveChart = false;
  let hasFilterableTable = false;
  let hasCartesian = false;
  let hasSparkline = false;
  let hasPolar = false;
  let hasRadar = false;
  // Document-local indexes are stable across renders and unique across nested/flat components.
  let componentIndex = 0;

  function renderComponent(spec: unknown, fixtures: Record<string, unknown[]>): string {
    const instance = componentIndex++;
    const component =
      typeof spec === "object" && spec !== null && "props" in spec
        ? "component" in spec
          ? spec.component
          : undefined
        : "<invalid spec>";
    let content = `<div class="dk-unknown">Unknown component: ${escapeHtml(component)}</div>`;

    if (component === "DataTable") {
      const { props } = DataTableSpec.parse(spec);
      hasFilterableTable ||= props.filterable;
      const rows = resolveDataRef(props.dataRef, fixtures);
      // Pagination is opt-in even though the contract retains its pageSize default.
      const input = spec as { props: { pageSize?: number } };
      content = renderDataTable({ ...props, pageSize: input.props.pageSize ?? Math.max(1, rows.length) }, rows, instance);
    } else if (component === "MetricCard") {
      const { props } = MetricCardSpec.parse(spec);
      hasSparkline ||= props.sparkline !== undefined;
      content = renderMetricCard(props);
    } else if (component === "ChartCard") {
      let { props } = ChartCardSpec.parse(spec);
      const input = spec as { props: { showLabels?: boolean } };
      if (isSeriesReference(props) && props.stacked && input.props.showLabels === undefined) props = { ...props, showLabels: false };
      hasCartesian ||= isSeriesReference(props) && dkIsCartesian(props);
      const controlled = isSeriesReference(props) && props.controls === true;
      hasInteractiveChart ||= props.interactive === true || controlled;
      const ref = Array.isArray(props.dataRef) ? props.dataRef[0] : props.dataRef;
      const rows = ref === undefined ? undefined : resolveDataRef(ref, fixtures);
      content = controlled ? renderChartCard(props, undefined, controlData!.datasets, instance)
        : renderChartCard(props, isSeriesReference(props) && !dkIsCartesian(props) ? resolveChartSeries(rows!, props) : rows, undefined, instance);
    } else if (component === "DonutChart") {
      const { props } = DonutChartSpec.parse(spec);
      content = renderDonutChart(props);
    } else if (component === "Leaderboard") {
      const { props } = LeaderboardSpec.parse(spec);
      content = renderLeaderboard(props);
    } else if (component === "ProgressBar") {
      const { props } = ProgressBarSpec.parse(spec);
      content = renderProgressBar(props);
    } else if (component === "MultiRingDonut") {
      const { props } = MultiRingDonutSpec.parse(spec);
      hasPolar = true;
      content = renderMultiRingDonut(props);
    } else if (component === "GaugeChart") {
      const { props } = GaugeChartSpec.parse(spec);
      hasPolar = true;
      content = renderGaugeChart(props);
    } else if (component === "RadialProgress") {
      const { props } = RadialProgressSpec.parse(spec);
      hasPolar = true;
      content = renderRadialProgress(props);
    } else if (component === "RadarChart") {
      const { props } = RadarChartSpec.parse(spec);
      hasRadar = true;
      content = renderRadarChart(props);
    }

    return content;
  }

  const components = specs
    .map((spec) => {
      if (typeof spec === "object" && spec !== null && "component" in spec &&
          spec.component === "DashboardGrid" && "props" in spec) {
        const { props } = DashboardGridSpec.parse(spec);
        // Keep child input presence intact; parsing the grid applies child defaults.
        const input = spec as { props: { children: { spec: unknown }[] } };
        const originals = new Map(props.children.map((child, index) =>
          [child.spec, input.props.children[index].spec] as const,
        ));
        return renderDashboardGrid(props, fixtures, (child, childFixtures) =>
          renderComponent(originals.get(child) ?? child, childFixtures),
        );
      }

      const component = typeof spec === "object" && spec !== null && "component" in spec
        ? spec.component
        : undefined;
      const itemClass = component === "DataTable" || component === "ChartCard" ||
        component === "DonutChart" || component === "Leaderboard"
        ? "dk-item dk-item-panel"
        : "dk-item";
      return `<div class="${escapeHtml(itemClass)}">${renderComponent(spec, fixtures)}</div>`;
    })
    .join("");

  return (
    `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Dashboard Kit Preview</title><style>${styles}${hasInteractiveChart || hasFilterableTable ? interactiveStylesheet : ""}${controlData ? controlsStylesheet : ""}${hasCartesian ? cartesianStylesheet : ""}${hasSparkline ? sparklineStylesheet : ""}${hasPolar ? semanticFillTokens + polarStylesheet : ""}${hasRadar ? radarStylesheet : ""}</style>${controlData ? `<script type="application/json" id="dk-datasets">${controlData.json}</script>` : ""}</head>` +
    `<body><main class="dk-grid dk-shell">${components}</main><script>${hasFilterableTable ? managedSortingScript : sortingScript}</script>${controlData ? `<script>${chartControlsClientScript(controlData.extended)}</script>` : ""}</body></html>`
  );
}
