import type { SeriesChartProps } from "./chart-series.js";
import { escapeHtml } from "./html.js";
import { chartInteractionScript, interactiveLegend } from "./chart-interactive.js";
import { dkRenderChartSvg, type ChartControlConfig, type ControlDatasets } from "./chart-controls-svg.js";
import { dkIsCartesian, type CartesianConfig } from "./chart-cartesian-types.js";
import { dkRenderCartesianSvg } from "./chart-cartesian-svg.js";

export function applyCartesianModifiers(config: CartesianConfig, props: SeriesChartProps): void {
  // Omit false/default values so existing config JSON and complete HTML remain identical.
  if (props.stacked) config.stacked = true;
  if (props.normalized) config.normalized = true;
  if (props.orientation === "horizontal") config.orientation = "horizontal";
  if (props.y2 !== undefined) config.y2 = props.y2;
  if (props.sizeKey !== undefined) config.sizeKey = props.sizeKey;
}

export function controlChartTypes(config: CartesianConfig): string[] {
  if (config.y2 !== undefined) return ["combo"];
  if (config.orientation === "horizontal") return ["bar"];
  if (config.stacked) return ["bar", "area"];
  return config.type === "area" ? ["line", "bar", "area"] : ["line", "bar"];
}

export function renderResolvedControlSvg(config: CartesianConfig, datasets: ControlDatasets): string {
  return dkIsCartesian(config) ? dkRenderCartesianSvg(config, datasets) : dkRenderChartSvg(config as ChartControlConfig, datasets);
}

export function cartesianSeriesNames(svg: string): string[] {
  return [...svg.matchAll(/<g class="dk-chart-series-\d+" data-dk-series="([^"]*)"/gu)].map((match) =>
    match[1].replace(/&(amp|quot|lt|gt);/gu, (_, entity: string) =>
      ({ amp: "&", quot: '"', lt: "<", gt: ">" } as Record<string, string>)[entity]));
}

export function renderCartesianCard(props: SeriesChartProps, rows: Record<string, unknown>[]): string {
  const ref = Array.isArray(props.dataRef) ? props.dataRef[0] : props.dataRef;
  const config: CartesianConfig = { ...props, dataRef: ref };
  const svg = dkRenderCartesianSvg(config, Object.fromEntries([[ref, { columns: [], rows }]]));
  const names = cartesianSeriesNames(svg);
  const legend = props.interactive ? interactiveLegend(names) : `<ul class="dk-chart-legend" aria-label="Chart series">${names.map((name, index) =>
    `<li class="dk-chart-legend-item"><span class="dk-chart-legend-swatch dk-chart-series-${escapeHtml(index % 8)}" aria-hidden="true"></span><span class="dk-chart-legend-label">${escapeHtml(name)}</span></li>`).join("")}</ul>`;
  return `<div class="dk-card dk-chart"${props.interactive ? " data-dk-chart-interactive" : ""} style="--dk-chart-height: ${escapeHtml(props.height)}px;">${props.title === undefined ? "" : `<div class="dk-chart-title">${escapeHtml(props.title)}</div>`}<div class="dk-chart-body"><div class="dk-chart-scroll">${svg}</div></div>${legend}${props.interactive ? chartInteractionScript : ""}</div>`;
}
