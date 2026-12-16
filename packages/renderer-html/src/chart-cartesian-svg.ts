import type { ControlDatasets } from "./chart-controls-svg.js";
import type { CartesianConfig, CartesianPoint } from "./chart-cartesian-types.js";
import { dkResolveCartesian } from "./chart-cartesian-data.js";
import { dkCartesianBands } from "./chart-cartesian-bands.js";
import { dkCartesianScale } from "./chart-cartesian-scales.js";

/** Pure SVG serializer, shared verbatim by server rendering and opt-in browser controls. */
export function dkRenderCartesianSvg(config: CartesianConfig, datasets: ControlDatasets): string {
  if (!Object.hasOwn(datasets, config.dataRef)) throw new Error("Selected dataset not found.");
  if (config.normalized && !config.stacked) throw new Error("normalized requires stacked: true");
  if (config.stacked && config.type !== "bar" && config.type !== "area") throw new Error("stacked is supported only for bar/area");
  if (config.orientation !== undefined && config.type !== "bar") throw new Error("orientation is supported only for bar");
  if (!["line", "bar", "area", "combo", "scatter", "bubble"].includes(config.type)) throw new Error("Unknown chart type.");
  const model = dkResolveCartesian(config, datasets[config.dataRef].rows);
  const bands = dkCartesianBands(config, model);
  const dots = config.type === "scatter" || config.type === "bubble";
  const horizontal = config.orientation === "horizontal";
  const height = config.height ?? 400;
  if (!Number.isInteger(height) || height <= 0 || height > 600) throw new Error("Invalid chart height.");
  const width = 800;
  const yScale = dkCartesianScale([...bands.flatMap((group) => group.points.flatMap((point) => [point.from, point.to])),
    ...(model.overlay?.points.map((point) => point.y) ?? [])], config.normalized);
  const xScale = dots ? dkCartesianScale(model.axes.map(Number)) : undefined;
  const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1,
    ...(config.format === "currency" ? { style: "currency", currency: "USD" } : {}) });
  const full = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2,
    ...(config.format === "currency" ? { style: "currency", currency: "USD" } : {}) });
  const kit = {
    escape(value: unknown): string { return String(value).replace(/[&<>"]/gu, (ch) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" } as Record<string, string>)[ch]); },
    c(value: number): string {
      if (!Number.isFinite(value)) throw new Error("Chart coordinates must be finite.");
      return String(Number(value.toFixed(6)));
    },
    xp(value: number): string { return `${kit.c(value / width * 100)}%`; },
    yp(value: number): string { return `${kit.c(value / height * 100)}%`; },
    label(x: string | number): string { return typeof x === "string" && x.endsWith("T00:00:00.000Z") ? x.slice(0, 10) : String(x); },
    value(y: number, tick = false): string {
      const text = config.normalized && tick ? `${Number(y.toFixed(2))}%` : (tick ? compact : full).format(y) + (config.format === "percent" ? "%" : "");
      return kit.escape(text);
    },
    actual(tick: number): number { return Math.max(-Number.MAX_VALUE, Math.min(Number.MAX_VALUE, tick * yScale.magnitude)); },
    tip(name: string, point: CartesianPoint): string {
      return `${kit.escape(name)} — ${kit.escape(kit.label(point.x))}: ${kit.value(point.y)}` +
        (point.size === undefined ? "" : `; ${kit.escape(config.sizeKey)}: ${kit.escape(point.size)}`);
    },
  };
  const labels = model.axes.map((x) => kit.label(x));
  const rotate = !horizontal && (labels.reduce((sum, label) => sum + label.length, 0) / labels.length > 5 || labels.length > 20);
  const left = horizontal ? Math.min(220, Math.max(90, ...labels.map((label) => label.length * 7 + 16)))
    : Math.min(170, Math.max(80, ...yScale.ticks.map((tick) => kit.value(kit.actual(tick), true).length * 6.5 + 12)));
  const top = Math.min(20, height * 0.08);
  const bottom = Math.min(rotate ? 110 : 66, height * 0.4);
  const plotWidth = width - left - 28, plotHeight = height - top - bottom;
  const order = new Map(model.axes.map((x, index) => [x, index]));
  const orders = model.axes.map((x) => model.kind === "date" ? Date.parse(String(x)) : Number(x));
  const xMagnitude = orders.reduce((max, x) => Number.isFinite(x) ? Math.max(max, Math.abs(x)) : max, 0) || 1;
  const first = orders[0] / xMagnitude, span = orders.at(-1)! / xMagnitude - first;
  const sizes = model.series.flatMap((group) => group.points.map((point) => point.size ?? 0));
  const minSize = Math.min(...sizes), maxSize = Math.max(...sizes);
  const paint = {
    xFraction(x: string | number): number {
      if (dots) return (Number(x) / xScale!.magnitude - xScale!.min) / (xScale!.max - xScale!.min);
      if (horizontal || model.kind === "category" || config.type === "bar" || config.type === "combo") return (order.get(x)! + 0.5) / model.axes.length;
      const n = model.kind === "date" ? Date.parse(String(x)) : Number(x);
      return span === 0 ? 0.5 : 0.5 / model.axes.length + (n / xMagnitude - first) / span * (1 - 1 / model.axes.length);
    },
    yFraction(y: number): number { return (yScale.max - y / yScale.magnitude) / (yScale.max - yScale.min); },
    x(x: string | number): number { return left + paint.xFraction(x) * plotWidth; },
    y(y: number): number { return top + paint.yFraction(y) * plotHeight; },
    path(points: { x: string | number; to: number }[]): string {
      return points.map((point, index) => `${index ? "L" : "M"} ${kit.c(paint.xFraction(point.x))} ${kit.c(paint.yFraction(point.to))}`).join(" ");
    },
    plot(content: string): string {
      return `<svg x="${kit.xp(left)}" y="${kit.yp(top)}" width="${kit.xp(plotWidth)}" height="${kit.yp(plotHeight)}" viewBox="0 0 1 1" preserveAspectRatio="none" overflow="visible">${content}</svg>`;
    },
    line(points: CartesianPoint[], name: string): string {
      const path = paint.path(points.map((point) => ({ ...point, to: point.y })));
      return paint.plot(`<path class="dk-chart-line dk-chart-series-line dk-cartesian-line" d="${kit.escape(path)}" fill="none" stroke-width="2"><title>${kit.escape(name)}</title></path>`) +
        points.map((point) => `<circle class="dk-chart-point dk-chart-series-point" cx="${kit.xp(paint.x(point.x))}" cy="${kit.yp(paint.y(point.y))}" r="3"><title>${kit.tip(name, point)}</title></circle>`).join("");
    },
    group(index: number, name: string, content: string): string {
      return `<g class="dk-chart-series-${kit.c(index % 8)}" data-dk-series="${kit.escape(name)}" data-dk-series-index="${kit.c(index)}">${content}</g>`;
    },
  };
  const marks = bands.map((group, index) => {
    let content: string;
    if (dots) {
      content = group.points.map((point) => {
        const radius = config.type === "bubble" ? maxSize === minSize ? 7 : 2 + 10 * Math.sqrt((point.size! - minSize) / (maxSize - minSize)) : 3;
        return `<circle class="dk-chart-point dk-chart-series-point dk-chart-${kit.escape(config.type)}" data-x="${kit.escape(point.x)}" data-y="${kit.escape(point.y)}" cx="${kit.xp(paint.x(point.x))}" cy="${kit.yp(paint.y(point.y))}" r="${kit.c(radius)}"><title>${kit.tip(group.name, point)}</title></circle>`;
      }).join("");
    } else if (config.type === "area") {
      const line = paint.path(group.points);
      const reverse = [...group.points].reverse().map((point) => `L ${kit.c(paint.xFraction(point.x))} ${kit.c(paint.yFraction(point.from))}`).join(" ");
      content = paint.plot(`<path class="dk-chart-area" d="${kit.escape(`${line} ${reverse} Z`)}"><title>${kit.escape(group.name)}</title></path><path class="dk-chart-line dk-chart-series-line" d="${kit.escape(line)}" fill="none" stroke-width="2"><title>${kit.escape(group.name)}</title></path>`) + group.points.map((point) =>
        `<circle class="dk-chart-point dk-chart-series-point" cx="${kit.xp(paint.x(point.x))}" cy="${kit.yp(paint.y(point.to))}" r="2.5"><title>${kit.tip(group.name, point)}</title></circle>`).join("");
    } else if (config.type === "line") {
      content = paint.line(group.points, group.name);
    } else {
      const band = (horizontal ? plotHeight : plotWidth) / model.axes.length * 0.76;
      const slot = config.stacked ? band : band / bands.length;
      content = group.points.map((point) => {
        const center = horizontal ? top + (order.get(point.x)! + 0.5) / model.axes.length * plotHeight : paint.x(point.x);
        const start = center - band / 2 + (config.stacked ? 0 : index * slot) + slot * 0.08;
        const a = paint.yFraction(point.from), b = paint.yFraction(point.to);
        const attrs = horizontal
          ? `x="${kit.xp(left + (1 - Math.max(a, b)) * plotWidth)}" y="${kit.yp(start)}" width="${kit.xp(Math.abs(a - b) * plotWidth)}" height="${kit.yp(slot * 0.84)}"`
          : `x="${kit.xp(start)}" y="${kit.yp(top + Math.min(a, b) * plotHeight)}" width="${kit.xp(slot * 0.84)}" height="${kit.yp(Math.abs(a - b) * plotHeight)}"`;
        const labelPosition = horizontal
          ? `x="${kit.xp(left + (1 - b) * plotWidth)}" y="${kit.yp(start + slot * 0.42)}" dx="${point.to >= point.from ? 6 : -6}" text-anchor="${point.to >= point.from ? "start" : "end"}" dominant-baseline="middle"`
          : `x="${kit.xp(start + slot * 0.42)}" y="${kit.yp(paint.y(point.to))}" dy="-6" text-anchor="middle"`;
        const label = config.showLabels ? `<text class="dk-chart-data-label" ${labelPosition}>${kit.value(config.normalized ? point.to - point.from : point.y, true)}</text>` : "";
        return `<rect class="dk-chart-bar dk-chart-series-bar${config.stacked ? " dk-chart-stacked-segment" : ""}" data-x="${kit.escape(point.x)}" data-value="${kit.escape(point.y)}" data-stack-start="${kit.c(point.from)}" data-stack-end="${kit.c(point.to)}" ${attrs} rx="2"><title>${kit.tip(group.name, point)}</title></rect>${label}`;
      }).join("");
    }
    return paint.group(index, group.name, content);
  }).join("") + (model.overlay ? paint.group(bands.length, model.overlay.name, paint.line(model.overlay.points, model.overlay.name)) : "");
  const grid = yScale.ticks.map((tick) => {
    const fraction = (tick - yScale.min) / (yScale.max - yScale.min);
    const label = kit.value(kit.actual(tick), true);
    if (horizontal) {
      const x = left + fraction * plotWidth;
      return `<line class="dk-chart-grid" x1="${kit.xp(x)}" y1="${kit.yp(top)}" x2="${kit.xp(x)}" y2="${kit.yp(top + plotHeight)}"/><text class="dk-chart-label" x="${kit.xp(x)}" y="${kit.yp(top + plotHeight + 26)}" text-anchor="middle">${label}</text>`;
    }
    const y = top + (1 - fraction) * plotHeight;
    return `<line class="dk-chart-grid" x1="${kit.xp(left)}" y1="${kit.yp(y)}" x2="${kit.xp(left + plotWidth)}" y2="${kit.yp(y)}"/><text class="dk-chart-label" x="${kit.xp(left - 10)}" y="${kit.yp(y)}" text-anchor="end" dominant-baseline="middle">${label}</text>`;
  }).join("");
  const axis = dots ? xScale!.ticks.map((tick) => `<text class="dk-chart-label" x="${kit.xp(left + (tick - xScale!.min) / (xScale!.max - xScale!.min) * plotWidth)}" y="${kit.yp(top + plotHeight + 28)}" text-anchor="middle">${kit.escape(new Intl.NumberFormat("en-US", { notation: "compact" }).format(Math.max(-Number.MAX_VALUE, Math.min(Number.MAX_VALUE, tick * xScale!.magnitude))))}</text>`).join("") : model.axes.map((x, index) => {
    if (horizontal) return `<text class="dk-chart-label dk-chart-category-label" x="${kit.xp(left - 12)}" y="${kit.yp(top + (index + 0.5) / model.axes.length * plotHeight)}" text-anchor="end" dominant-baseline="middle">${kit.escape(labels[index])}</text>`;
    const px = kit.xp(paint.x(x)), py = kit.yp(top + plotHeight + Math.min(38, bottom * 0.6));
    return `<text class="dk-chart-label dk-chart-x-label${rotate ? " dk-chart-x-label-rotated" : ""}" x="${px}" y="${py}" text-anchor="${rotate ? "start" : "middle"}"${rotate ? ` style="transform-origin: ${px} ${py};"` : ""}>${kit.escape(labels[index])}</text>`;
  }).join("");
  const minWidth = dots || horizontal ? 600 : Math.max(600, model.axes.length * Math.max(80, config.stacked ? 80 : bands.length * 24));
  const name = kit.escape(config.title ?? `${config.type} chart`);
  return `<svg class="dk-chart-svg dk-cartesian" data-chart-type="${kit.escape(config.type)}" data-normalized="${config.normalized === true}" xmlns="http://www.w3.org/2000/svg" width="800" height="${kit.c(height)}" style="width: 100%; height: 100%; min-width: max(100%, ${kit.c(minWidth)}px);${horizontal ? ` min-height: ${kit.c(Math.max(200, model.axes.length * 28))}px;` : ""}" role="img" aria-label="${name}"><title>${name}</title>${grid}${marks}${axis}</svg>`;
}
