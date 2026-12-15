export type ControlColumn = { name: string; type: "string" | "number" | "date" | "mixed" };
export type ControlDataset = { columns: ControlColumn[]; rows: Record<string, unknown>[] };
export type ControlDatasets = Record<string, ControlDataset>;
export type ChartControlConfig = {
  dataRef: string; type: "line" | "bar"; x: string; y: string; seriesBy?: string;
  aggregate?: "sum" | "avg" | "count" | "min" | "max";
  format?: "number" | "currency" | "percent"; title?: string; height?: number; showLabels?: boolean;
};

/** Self-contained pure kernel: executed on the server and emitted verbatim for the browser. */
export function dkRenderChartSvg(config: ChartControlConfig, datasets: ControlDatasets): string {
  // Object methods avoid compiler-injected named-function helpers in serialized code.
  const kit = {
    escape(value: unknown): string {
      return String(value).replace(/[&<>"]/gu, (character: string) =>
        ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" } as Record<string, string>)[character]);
    },
    number(value: unknown): number {
      return typeof value === "number" ? value : typeof value === "string" &&
        /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/iu.test(value.trim()) ? Number(value) : NaN;
    },
    coordinate(value: number): string {
      if (!Number.isFinite(value)) throw new Error("Chart coordinates must be finite.");
      return String(Number(value.toFixed(6)));
    },
    axis(value: unknown, kind: string): string | number {
      if (kind === "number") {
        const number = kit.number(value);
        if (Number.isFinite(number)) return number;
      } else if (kind === "date") {
        const text = String(value);
        const dated = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/u.test(text) ? `${text}Z` : text;
        const time = value instanceof Date ? value.getTime() : Date.parse(dated);
        if (Number.isFinite(time)) return new Date(time).toISOString();
      } else if (typeof value === "string" || typeof value === "boolean" ||
          (typeof value === "number" && Number.isFinite(value))) return String(value);
      throw new Error("The selected X column has missing or invalid values.");
    },
    label(value: string | number): string {
      return typeof value === "string" && value.endsWith("T00:00:00.000Z") ? value.slice(0, 10) : String(value);
    },
  };
  if (!Object.hasOwn(datasets, config.dataRef)) throw new Error("Selected dataset not found.");
  const dataset = datasets[config.dataRef];
  const xColumn = dataset.columns.find((column) => column.name === config.x);
  const yColumn = dataset.columns.find((column) => column.name === config.y && column.type === "number");
  if (!xColumn) throw new Error("Choose an X column from the selected dataset.");
  if (!yColumn) throw new Error("Choose a numeric Y column from the selected dataset.");
  if (config.type !== "line" && config.type !== "bar") throw new Error("Choose line or bar.");
  const aggregate = config.aggregate ?? "sum";
  if (!["sum", "avg", "count", "min", "max"].includes(aggregate)) throw new Error("Unknown aggregation.");
  if (dataset.rows.length === 0) throw new Error("The selected dataset is empty.");
  const groups = new Map<string | number | boolean, Map<string | number, number[]>>();
  for (const row of dataset.rows) {
    if (!Object.hasOwn(row, config.x) || !Object.hasOwn(row, config.y)) throw new Error("A selected column is missing from a row.");
    const x = kit.axis(row[config.x], xColumn.type);
    const group = config.seriesBy ? row[config.seriesBy] : config.y;
    if (typeof group !== "string" && typeof group !== "boolean" && !(typeof group === "number" && Number.isFinite(group))) {
      throw new Error("The selected series column has missing or invalid values.");
    }
    const value = aggregate === "count" ? 1 : kit.number(row[config.y]);
    if (!Number.isFinite(value)) throw new Error("The selected Y column must contain finite numbers.");
    if (!groups.has(group)) groups.set(group, new Map());
    const buckets = groups.get(group)!;
    if (!buckets.has(x)) buckets.set(x, []);
    buckets.get(x)!.push(value);
  }
  const series = [...groups].sort(([a], [b]) => String(a).localeCompare(String(b), "en-US", { numeric: true }) ||
    (typeof a).localeCompare(typeof b) || (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0))
    .map(([key, buckets]) => {
      if (buckets.size > 50) throw new Error(`ChartCard series "${String(key)}" exceeds the 50-point limit (${buckets.size} points after aggregation).`);
      return { name: String(key), points: [...buckets].map(([x, values]) => {
        let y: number;
        switch (aggregate) {
          case "count": y = values.length; break;
          case "avg": y = values.reduce((sum, value) => sum + value / values.length, 0); break;
          case "min": y = values.reduce((minimum, value) => Math.min(minimum, value), Infinity); break;
          case "max": y = values.reduce((maximum, value) => Math.max(maximum, value), -Infinity); break;
          default: y = values.reduce((sum, value) => sum + value, 0);
        }
        if (!Number.isFinite(y)) throw new Error("The selected aggregation is not a finite number.");
        return { x, y };
      }) };
    });
  const axes = [...new Set(series.flatMap((group) => group.points.map((point) => point.x)))].sort((a, b) =>
    xColumn.type === "number" ? Number(a) - Number(b) : xColumn.type === "date"
      ? Date.parse(String(a)) - Date.parse(String(b)) : String(a).localeCompare(String(b), "en-US", { numeric: true }));
  const indices = new Map(axes.map((value, index) => [value, index]));
  for (const group of series) group.points.sort((a, b) => indices.get(a.x)! - indices.get(b.x)!);
  const points = series.flatMap((group) => group.points);
  const magnitude = points.reduce((maximum, point) => Math.max(maximum, Math.abs(point.y)), 0) || 1;
  const minimum = points.reduce((minimum, point) => Math.min(minimum, point.y / magnitude), 0);
  const maximum = points.reduce((maximum, point) => Math.max(maximum, point.y / magnitude), 0);
  const padded = maximum > 0 ? maximum * 1.15 : minimum < 0 ? 0.15 : 1;
  const step = 10 ** (Math.floor(Math.log10(magnitude) + Math.log10(padded)) - 1 - Math.log10(magnitude));
  const domainMax = Math.ceil(padded / step) * step;
  const range = domainMax - minimum;
  const height = config.height ?? 400;
  if (!Number.isInteger(height) || height <= 0 || height > 600) throw new Error("Invalid chart height.");
  const format = config.format ?? "number";
  if (!["number", "currency", "percent"].includes(format)) throw new Error("Unknown value format.");
  const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1,
    ...(format === "currency" ? { style: "currency", currency: "USD" } : {}) });
  const full = new Intl.NumberFormat("en-US", { ...(format === "currency" ? { style: "currency", currency: "USD" } : {}) });
  const ticks = Array.from({ length: 5 }, (_, index) => minimum + range * index / 4);
  const tickLabels = ticks.map((tick) => kit.escape(compact.format(Math.max(-Number.MAX_VALUE,
    Math.min(Number.MAX_VALUE, tick * magnitude))) + (format === "percent" ? "%" : "")));
  const labels = axes.map((value) => kit.label(value));
  const rotate = labels.reduce((sum, label) => sum + label.length, 0) / axes.length > 5 || axes.length > 20;
  const width = 800;
  const left = Math.min(160, Math.max(80, ...tickLabels.map((label) => label.length * 6.5 + 12)));
  const top = Math.min(16, height * 0.1);
  const bottom = Math.min(rotate ? 110 : 66, height * 0.4);
  const plotWidth = width - left - 24;
  const plotHeight = height - top - bottom;
  const orders = axes.map((value) => xColumn.type === "date" ? Date.parse(String(value)) : Number(value));
  const xMagnitude = orders.reduce((maximum, value) => Math.max(maximum, Math.abs(value)), 0) || 1;
  const xMinimum = orders[0] / xMagnitude;
  const xRange = orders[orders.length - 1] / xMagnitude - xMinimum;
  const paint = {
    xFraction(value: string | number): number {
      if (xColumn.type !== "number" && xColumn.type !== "date") return (indices.get(value)! + 0.5) / axes.length;
      const order = xColumn.type === "date" ? Date.parse(String(value)) : Number(value);
      return xRange === 0 ? 0.5 : 0.5 / axes.length + (order / xMagnitude - xMinimum) / xRange * (1 - 1 / axes.length);
    },
    yFraction(value: number): number { return (domainMax - value / magnitude) / range; },
    x(value: string | number): number { return left + paint.xFraction(value) * plotWidth; },
    y(value: number): number { return top + paint.yFraction(value) * plotHeight; },
    xp(value: number): string { return `${kit.coordinate(value / width * 100)}%`; },
    yp(value: number): string { return `${kit.coordinate(value / height * 100)}%`; },
    tooltip(name: string, point: { x: string | number; y: number }): string {
      return `${kit.escape(name)} — ${kit.escape(kit.label(point.x))}: ${kit.escape(full.format(point.y) + (format === "percent" ? "%" : ""))}`;
    },
    marks(group: typeof series[number], index: number): string {
      let content: string;
      if (config.type === "line") {
        const d = group.points.map((point, i) => `${i === 0 ? "M" : "L"} ${kit.coordinate(paint.xFraction(point.x))} ${kit.coordinate(paint.yFraction(point.y))}`).join(" ");
        content = `<svg x="${paint.xp(left)}" y="${paint.yp(top)}" width="${paint.xp(plotWidth)}" height="${paint.yp(plotHeight)}" viewBox="0 0 1 1" preserveAspectRatio="none" overflow="visible"><path class="dk-chart-line dk-chart-series-line" d="${kit.escape(d)}" stroke-width="2" fill="none"><title>${kit.escape(group.name)}</title></path></svg>` +
          group.points.map((point) => `<circle class="dk-chart-point dk-chart-series-point" cx="${paint.xp(paint.x(point.x))}" cy="${paint.yp(paint.y(point.y))}" r="3"><title>${paint.tooltip(group.name, point)}</title></circle>`).join("");
      } else {
        const gaps = axes.slice(1).map((value, i) => paint.x(value) - paint.x(axes[i]));
        const barSlot = Math.min(plotWidth / axes.length, ...gaps) * 0.76 / series.length;
        const zero = paint.y(0);
        content = group.points.map((point) => {
          const center = paint.x(point.x) - barSlot * series.length / 2 + (index + 0.5) * barSlot;
          const y = Math.min(zero, paint.y(point.y));
          return `<rect class="dk-chart-bar dk-chart-series-bar" x="${paint.xp(center - barSlot * 0.42)}" y="${paint.yp(y)}" width="${paint.xp(barSlot * 0.84)}" height="${paint.yp(Math.abs(zero - paint.y(point.y)))}" rx="2"><title>${paint.tooltip(group.name, point)}</title></rect>` +
            (config.showLabels === false ? "" : `<text class="dk-chart-data-label" x="${paint.xp(center)}" y="${paint.yp(y)}" dy="-6" text-anchor="middle" font-size="10" fill="var(--brand-color-text,#111)">${kit.escape(compact.format(point.y) + (format === "percent" ? "%" : ""))}</text>`);
        }).join("");
      }
      return `<g class="dk-chart-series-${kit.escape(index % 8)}" data-dk-series="${kit.escape(group.name)}" data-dk-series-index="${kit.escape(index)}">${content}</g>`;
    },
  };
  const grid = ticks.map((tick, index) => {
    const y = top + (domainMax - tick) / range * plotHeight;
    return `<line class="dk-chart-grid" x1="${paint.xp(left)}" y1="${paint.yp(y)}" x2="${paint.xp(width - 24)}" y2="${paint.yp(y)}"/><text class="dk-chart-label" x="${paint.xp(left - 10)}" y="${paint.yp(y)}" text-anchor="end" dominant-baseline="middle">${tickLabels[index]}</text>`;
  }).join("");
  const labelY = height - bottom + Math.min(38, bottom * 0.6);
  const axisLabels = axes.map((value, index) => `<text class="dk-chart-label dk-chart-x-label${rotate ? " dk-chart-x-label-rotated" : ""}" x="${paint.xp(paint.x(value))}" y="${paint.yp(labelY)}" text-anchor="${rotate ? "start" : "middle"}"${rotate ? ` style="transform-origin: ${paint.xp(paint.x(value))} ${paint.yp(labelY)};"` : ""}><title>${kit.escape(labels[index])}</title>${kit.escape(labels[index])}</text>`).join("");
  const name = kit.escape(config.title ?? (config.type === "bar" ? "Bar chart" : "Line chart"));
  const minSlot = config.type === "bar" ? Math.max(80, series.length * 24) : 80;
  return `<svg class="dk-chart-svg" xmlns="http://www.w3.org/2000/svg" width="800" height="${kit.coordinate(height)}" style="width: 100%; height: 100%; min-width: max(100%, calc(${kit.escape(axes.length)} * ${kit.escape(minSlot)}px), 600px);" role="img" aria-label="${name}"><title>${name}</title>${grid}${series.map((group, index) => paint.marks(group, index)).join("")}${axisLabels}</svg>`;
}
