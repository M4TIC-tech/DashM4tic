import type { RadarChartSpec } from "@m4tic/core";
import { escapeHtml } from "./html.js";
import { polarToCartesian, rangeFraction } from "./polar-geometry.js";
import { formatPolarValue } from "./polar-format.js";

/** Round upward to 1/2/5 times a power of ten; retain extreme finite maxima. */
function niceMax(observed: number): number {
  if (observed === 0) return 1;
  const power = 10 ** Math.floor(Math.log10(observed));
  if (power === 0) return observed;
  const fraction = observed / power;
  const rounded = (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10) * power;
  return Number.isFinite(rounded) ? Math.max(observed, rounded) : observed;
}

export function renderRadarChart(props: RadarChartSpec["props"]): string {
  const observed = Math.max(0, ...props.series.flatMap((series) => series.values));
  const maximum = props.max ?? niceMax(observed), size = props.size ?? 400;
  if (!Number.isFinite(observed) || !Number.isFinite(maximum) || maximum <= 0 || maximum < observed ||
      (props.min !== undefined && props.min !== 0) || props.series.some((series) => series.values.length !== props.axes.length || series.values.some((value) => value < 0))) {
    throw new Error("RadarChart requires non-negative values matching the axes, min 0, and max >= every value.");
  }
  // Compact charts reserve enough room for readable labels outside the top tick.
  const center = size / 2, radius = Math.min(size * 0.38, center - 24);
  const labelRadius = radius + Math.max(12, size * 0.03);
  const tickSize = Number(Math.min(10, radius / 4 - 1).toFixed(2));
  const angle = (index: number) => -Math.PI / 2 + index / props.axes.length * Math.PI * 2;
  const point = (r: number, index: number) => polarToCartesian(center, center, r, angle(index))
    .split(" ").map((value) => Number(Number(value).toFixed(2)));
  const points = (r: number) => props.axes.map((_, index) => point(r, index).join(",")).join(" ");
  const format = (value: number) => formatPolarValue(value, props.format);
  const rings = [0.25, 0.5, 0.75, 1].map((level) => `<polygon points="${escapeHtml(points(radius * level))}"/>`).join("");
  const spokes = props.axes.map((_, index) => {
    const [x, y] = point(radius, index);
    return `<line x1="${escapeHtml(center)}" y1="${escapeHtml(center)}" x2="${escapeHtml(x)}" y2="${escapeHtml(y)}"/>`;
  }).join("");
  const axes = props.axes.map((label, index) => {
    const [x, y] = point(labelRadius, index), direction = Math.cos(angle(index));
    const anchor = direction > 0.1 ? "start" : direction < -0.1 ? "end" : "middle";
    const width = anchor === "start" ? size - x - 4 : anchor === "end" ? x - 4 : 2 * Math.min(x - 4, size - x - 4);
    const limit = Math.max(1, Math.min(props.axes.length > 5 ? 18 : 24, Math.floor(width / 6)));
    const letters = Array.from(label), truncated = letters.length > limit;
    const visible = truncated ? letters.slice(0, limit - 1).join("") + "…" : label;
    const fit = truncated ? ` textLength="${escapeHtml(Math.min(width, limit * 6).toFixed(2))}" lengthAdjust="spacingAndGlyphs"` : "";
    return `<text class="dk-radar-axis-label" x="${escapeHtml(x)}" y="${escapeHtml(y)}" text-anchor="${anchor}" dominant-baseline="middle"${fit}><title>${escapeHtml(label)}</title>${escapeHtml(visible)}</text>`;
  }).join("");
  const ticks = props.showAxisValues === false ? "" : [0, 0.25, 0.5, 0.75, 1].map((level) =>
    `<text class="dk-radar-tick-label" x="${escapeHtml(Number((center + 5).toFixed(2)))}" y="${escapeHtml(Number((center - radius * level).toFixed(2)))}" dominant-baseline="middle">${format(maximum * level)}</text>`,
  ).join("");
  const series = props.series.map((series, index) => {
    const vertices = series.values.map((value, axis) => point(radius * rangeFraction(value, 0, maximum), axis));
    const title = `${escapeHtml(series.name)} — ${props.axes.map((axis, i) => `${escapeHtml(axis)}: ${format(series.values[i])}`).join(", ")}`;
    const dots = vertices.map(([x, y], axis) => `<circle class="dk-radar-point dk-chart-series-${escapeHtml(index)}" cx="${escapeHtml(x)}" cy="${escapeHtml(y)}" r="3"><title>${escapeHtml(series.name)} — ${escapeHtml(props.axes[axis])}: ${format(series.values[axis])}</title></circle>`).join("");
    return `<polygon class="dk-radar-series dk-chart-series-${escapeHtml(index)}" points="${escapeHtml(vertices.map((vertex) => vertex.join(",")).join(" "))}"><title>${title}</title></polygon>${dots}`;
  }).join("");
  const legend = props.showLegend === false ? "" : `<ul class="dk-donut-legend" aria-label="Radar series">${props.series.map((series, index) =>
    `<li class="dk-donut-legend-item"><span class="dk-donut-swatch dk-chart-series-${escapeHtml(index)}" aria-hidden="true"></span><span class="dk-donut-legend-label" title="${escapeHtml(series.name)}">${escapeHtml(series.name)}</span></li>`,
  ).join("")}</ul>`;
  const name = `${props.title === undefined ? "" : `${props.title} — `}Radar chart: ${props.series.map((series) => series.name).join(", ")} — ${props.axes.length} axes`;
  const title = props.title === undefined ? "" : `<div class="dk-chart-title">${escapeHtml(props.title)}</div>`;
  return `<div class="dk-card dk-radar-card" style="--dk-radar-size: ${escapeHtml(size)}px;--dk-radar-tick-size: ${escapeHtml(tickSize)}px;">${title}<div class="dk-radar-content"><div class="dk-radar-plot"><svg xmlns="http://www.w3.org/2000/svg" class="dk-radar" viewBox="0 0 ${escapeHtml(size)} ${escapeHtml(size)}" role="img" aria-label="${escapeHtml(name)}"><title>${escapeHtml(name)}</title><g class="dk-radar-grid">${rings}${spokes}</g>${series}${axes}${ticks}</svg></div>${legend}</div></div>`;
}
