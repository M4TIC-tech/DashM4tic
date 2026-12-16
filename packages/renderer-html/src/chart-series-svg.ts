import type { ChartSeries, SeriesChartProps } from "./chart-series.js";
import { escapeHtml, formatValue } from "./html.js";
import { chartInteractionScript, chartTypeToggle, interactiveLegend, seriesGroup } from "./chart-interactive.js";

function coordinate(value: number): string {
  return escapeHtml(Number(value.toFixed(6)));
}

export function seriesAxisLabel(value: string | number): string {
  return typeof value === "string" && value.endsWith("T00:00:00.000Z") ? value.slice(0, 10) : String(value);
}

/** Only paths use a normalized nested viewBox; outer labels and markers retain fixed font/radius sizes. */
export function renderSeriesChart(props: SeriesChartProps & { type: "line" | "bar" }, series: ChartSeries[], instance = 0): string {
  const order = (x: string | number): number => typeof x === "number" ? x : Date.parse(x);
  const allPoints = series.flatMap((group) => group.points);
  if (allPoints.some((point) => !Number.isFinite(order(point.x)) || !Number.isFinite(point.y))) {
    throw new Error("ChartCard series contain an invalid X or Y value.");
  }
  const axes = [...new Map(allPoints.map((point) => [order(point.x), point.x])).entries()]
    .sort(([a], [b]) => a - b);
  const axisIndices = new Map(axes.map(([key], index) => [key, index]));
  const axisLabels = axes.map(([, value]) => seriesAxisLabel(value));
  const magnitude = allPoints.reduce((maximum, point) => Math.max(maximum, Math.abs(point.y)), 0) || 1;
  const minimum = allPoints.reduce((minimum, point) => Math.min(minimum, point.y / magnitude), 0);
  const maximum = allPoints.reduce((maximum, point) => Math.max(maximum, point.y / magnitude), 0);
  const paddedMax = maximum > 0 ? maximum * 1.15 : minimum < 0 ? 0.15 : 1;
  const exponent = Math.floor(Math.log10(magnitude) + Math.log10(paddedMax)) - 1;
  const step = 10 ** (exponent - Math.log10(magnitude));
  const domainMax = Math.ceil(paddedMax / step) * step;
  const range = domainMax - minimum;
  const formatter = new Intl.NumberFormat("en-US", {
    notation: "compact", maximumFractionDigits: 1,
    ...(props.format === "currency" ? { style: "currency", currency: "USD" } : {}),
  });
  const compact = (value: number): string => escapeHtml(formatter.format(value) + (props.format === "percent" ? "%" : ""));
  const format = (value: number): string => props.format === "percent"
    ? escapeHtml(`${value.toLocaleString("en-US", { maximumFractionDigits: 2 })}%`)
    : formatValue(value, props.format);
  const ticks = Array.from({ length: 5 }, (_, index) => minimum + range * index / 4);
  const tickLabels = ticks.map((tick) => compact(Math.max(-Number.MAX_VALUE, Math.min(Number.MAX_VALUE, tick * magnitude))));
  const rotateLabels = axisLabels.reduce((sum, label) => sum + label.length, 0) / axes.length > 5 || axes.length > 20;
  const width = 800;
  const height = props.height;
  const left = Math.min(160, Math.max(80, ...tickLabels.map((label) => label.length * 6.5 + 12)));
  const right = 24;
  const top = Math.min(16, height * 0.1);
  const bottom = Math.min(rotateLabels ? 110 : 66, height * 0.4);
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const xMagnitude = axes.reduce((largest, [value]) => Math.max(largest, Math.abs(value)), 0) || 1;
  const xMinimum = axes[0][0] / xMagnitude;
  const xRange = axes[axes.length - 1][0] / xMagnitude - xMinimum;
  const xFraction = (value: string | number): number => props.type === "bar" && !props.interactive
    ? (axisIndices.get(order(value))! + 0.5) / axes.length
    : xRange === 0 ? 0.5 : 0.5 / axes.length + (order(value) / xMagnitude - xMinimum) / xRange * (1 - 1 / axes.length);
  const yFraction = (value: number): number => (domainMax - value / magnitude) / range;
  const x = (value: string | number): number => left + xFraction(value) * plotWidth;
  const y = (value: number): number => top + yFraction(value) * plotHeight;
  const xPercent = (value: number): string => `${coordinate(value / width * 100)}%`;
  const yPercent = (value: number): string => `${coordinate(value / height * 100)}%`;
  const palette = (index: number): string => `dk-chart-series-${escapeHtml(index % 8)}`;
  const tooltip = (group: ChartSeries, point: ChartSeries["points"][number]): string =>
    `${escapeHtml(group.name)} — ${escapeHtml(seriesAxisLabel(point.x))}: ${format(point.y)}`;
  const grid = ticks.map((tick, index) => {
    const position = top + (domainMax - tick) / range * plotHeight;
    return `<line class="dk-chart-grid" x1="${xPercent(left)}" y1="${yPercent(position)}" x2="${xPercent(width - right)}" y2="${yPercent(position)}"/>` +
      `<text class="dk-chart-label" x="${xPercent(left - 10)}" y="${yPercent(position)}" text-anchor="end" dominant-baseline="middle">${tickLabels[index]}</text>`;
  }).join("");
  const labelY = height - bottom + Math.min(38, bottom * 0.6);
  const labels = axes.map(([, value], index) => {
    const label = axisLabels[index];
    const rotationClass = rotateLabels ? " dk-chart-x-label-rotated" : "";
    const rotationStyle = rotateLabels ? ` style="transform-origin: ${xPercent(x(value))} ${yPercent(labelY)};"` : "";
    return `<text class="dk-chart-label dk-chart-x-label${rotationClass}" x="${xPercent(x(value))}" y="${yPercent(labelY)}" text-anchor="${rotateLabels ? "start" : "middle"}"${rotationStyle}><title>${escapeHtml(label)}</title>${escapeHtml(label)}</text>`;
  }).join("");
  function lineMarks(): string {
    const pathFor = (group: ChartSeries, index: number): string => {
      const path = group.points.map((point, pointIndex) =>
        `${pointIndex === 0 ? "M" : "L"} ${coordinate(xFraction(point.x))} ${coordinate(yFraction(point.y))}`,
      ).join(" ");
      return `<path class="dk-chart-line dk-chart-series-line ${palette(index)}" d="${escapeHtml(path)}" stroke-width="2" fill="none"><title>${escapeHtml(group.name)}</title></path>`;
    };
    const pointsFor = (group: ChartSeries, index: number): string => group.points.map((point) =>
        `<circle class="dk-chart-point dk-chart-series-point ${palette(index)}" cx="${xPercent(x(point.x))}" cy="${yPercent(y(point.y))}" r="3"><title>${tooltip(group, point)}</title></circle>`,
      ).join("");
    const plot = (paths: string): string => `<svg x="${xPercent(left)}" y="${yPercent(top)}" width="${xPercent(plotWidth)}" height="${yPercent(plotHeight)}" viewBox="0 0 1 1" preserveAspectRatio="none" overflow="visible">${paths}</svg>`;
    return props.interactive
      ? series.map((group, index) => seriesGroup(group.name, index, plot(pathFor(group, index)) + pointsFor(group, index))).join("")
      : plot(series.map(pathFor).join("")) + series.map(pointsFor).join("");
  }
  function barMarks(): string {
    // Both interactive types share a quantitative X axis; bars fit the smallest interval.
    const gaps = axes.slice(1).map(([, value], index) => x(value) - x(axes[index][1]));
    const slot = props.interactive ? Math.min(plotWidth / axes.length, ...gaps) : plotWidth / axes.length;
    const groupWidth = slot * 0.76;
    const barSlot = groupWidth / series.length;
    const zeroY = y(0);
    return series.map((group, index) => {
      const bars = group.points.map((point) => {
      const center = x(point.x) - groupWidth / 2 + (index + 0.5) * barSlot;
      const barY = Math.min(zeroY, y(point.y));
      const label = props.showLabels
        ? `<text class="dk-chart-data-label" x="${xPercent(center)}" y="${yPercent(barY)}" dy="-6" text-anchor="middle" font-size="10" fill="var(--brand-color-text,#111)">${compact(point.y)}</text>` : "";
      return `<rect class="dk-chart-bar dk-chart-series-bar ${palette(index)}" x="${xPercent(center - barSlot * 0.42)}" y="${yPercent(barY)}" width="${xPercent(barSlot * 0.84)}" height="${yPercent(Math.abs(zeroY - y(point.y)))}" rx="2"><title>${tooltip(group, point)}</title></rect>${label}`;
      }).join("");
      return props.interactive ? seriesGroup(group.name, index, bars) : bars;
    }).join("");
  }
  const marks = props.interactive
    ? `<g data-dk-chart-type="line"${props.type === "bar" ? " hidden" : ""}>${lineMarks()}</g><g data-dk-chart-type="bar"${props.type === "line" ? " hidden" : ""}>${barMarks()}</g>`
    : props.type === "line" ? lineMarks() : barMarks();
  const title = props.title === undefined ? "" : `<div class="dk-chart-title">${escapeHtml(props.title)}</div>`;
  const legend = props.interactive ? interactiveLegend(series.map((group) => group.name)) : `<ul class="dk-chart-legend" aria-label="Chart series">${series.map((group, index) =>
    `<li class="dk-chart-legend-item"><span class="dk-chart-legend-swatch ${palette(index)}" aria-hidden="true"></span><span class="dk-chart-legend-label">${escapeHtml(group.name)}</span></li>`,
  ).join("")}</ul>`;
  const minSlot = props.type === "bar" || props.interactive ? Math.max(80, series.length * 24) : 80;
  const name = props.title ?? (props.type === "bar" ? "Bar chart" : "Line chart");
  return `<div class="dk-card dk-chart"${props.interactive ? " data-dk-chart-interactive" : ""} style="--dk-chart-height: ${coordinate(height)}px;">${title}${props.interactive ? chartTypeToggle(props.type, instance) : ""}<div class="dk-chart-body"><div class="dk-chart-scroll"><svg class="dk-chart-svg" xmlns="http://www.w3.org/2000/svg" width="${coordinate(width)}" height="${coordinate(height)}" style="width: 100%; height: 100%; min-width: max(100%, calc(${escapeHtml(axes.length)} * ${escapeHtml(minSlot)}px), 600px);" role="img" aria-label="${escapeHtml(name)}"><title>${escapeHtml(name)}</title>${grid}${marks}${labels}</svg></div></div>${legend}${props.interactive ? chartInteractionScript : ""}</div>`;
}
