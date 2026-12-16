import type { CartesianConfig, CartesianModel, CartesianPoint, CartesianSeries } from "./chart-cartesian-types.js";

/** Pure resolution kernel; this exact function is also emitted for browser controls. */
export function dkResolveCartesian(config: CartesianConfig, rows: Record<string, unknown>[]): CartesianModel {
  const kit = {
    number(value: unknown): number {
      return typeof value === "number" ? value : typeof value === "string" &&
        /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/iu.test(value.trim()) ? Number(value) : NaN;
    },
    axis(value: unknown): { x: string | number; kind: CartesianModel["kind"] } {
      const number = kit.number(value);
      if (Number.isFinite(number)) return { x: number, kind: "number" };
      if (value instanceof Date || (typeof value === "string" && /^\d{4}-\d{2}(?:-|$)/u.test(value))) {
        const text = String(value);
        const utc = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/u.test(text) ? `${text}Z` : text;
        const time = value instanceof Date ? value.getTime() : Date.parse(utc);
        const calendar = text.slice(0, 10);
        const calendarTime = Date.parse(`${calendar}T00:00:00Z`);
        const valid = !/^\d{4}-\d{2}-\d{2}$/u.test(calendar) ||
          (Number.isFinite(calendarTime) && new Date(calendarTime).toISOString().startsWith(calendar));
        if (Number.isFinite(time) && valid) return { x: new Date(time).toISOString(), kind: "date" };
        throw new Error("X values must contain valid ISO dates/timestamps.");
      }
      if (typeof value === "string" || typeof value === "boolean") return { x: String(value), kind: "category" };
      throw new Error("X values must contain finite numbers, ISO dates, or category labels.");
    },
    aggregate(values: number[]): number {
      let value: number;
      switch (config.aggregate ?? "sum") {
        case "sum": value = values.reduce((a, b) => a + b, 0); break;
        case "avg": value = values.reduce((a, b) => a + b / values.length, 0); break;
        case "count": value = values.length; break;
        case "min": value = values.reduce((a, b) => Math.min(a, b), Infinity); break;
        case "max": value = values.reduce((a, b) => Math.max(a, b), -Infinity); break;
        default: throw new Error("Unknown aggregation.");
      }
      if (!Number.isFinite(value)) throw new Error("ChartCard aggregation must be a finite number.");
      return value;
    },
  };
  if (rows.length === 0) throw new Error("ChartCard dataset is empty.");
  const dots = config.type === "scatter" || config.type === "bubble";
  const limit = config.type === "bubble" ? 100 : 200;
  if (dots && rows.length > limit) throw new Error(`${config.type} supports up to ${limit} points`);
  const groups = new Map<string | number | boolean, CartesianPoint[]>();
  let kind: CartesianModel["kind"] | undefined;
  const overlayBuckets = new Map<string | number, number[]>();
  for (const [index, row] of rows.entries()) {
    if (!row || typeof row !== "object" || Array.isArray(row)) throw new Error(`ChartCard row ${index + 1} must be a record.`);
    if (!Object.hasOwn(row, config.x) || !Object.hasOwn(row, config.y)) throw new Error("ChartCard selected X or Y column is missing.");
    const axis = kit.axis(row[config.x]);
    if (dots && axis.kind !== "number") throw new Error(`${config.type} requires numeric x and y`);
    if (kind !== undefined && kind !== axis.kind) throw new Error("ChartCard X column mixes incompatible value types.");
    kind = axis.kind;
    const y = !dots && config.aggregate === "count" ? 1 : kit.number(row[config.y]);
    if (!Number.isFinite(y)) throw new Error(dots ? `${config.type} requires numeric x and y` : `ChartCard Y column "${config.y}" must contain finite numbers.`);
    const key = config.seriesBy === undefined ? config.y : row[config.seriesBy];
    if (typeof key !== "string" && typeof key !== "boolean" && !(typeof key === "number" && Number.isFinite(key))) throw new Error("ChartCard series column is missing or invalid.");
    let size: number | undefined;
    if (config.type === "bubble") {
      size = config.sizeKey && Object.hasOwn(row, config.sizeKey) ? kit.number(row[config.sizeKey]) : NaN;
      if (!Number.isFinite(size) || size < 0) throw new Error("Bubble sizeKey must contain non-negative finite numbers.");
    }
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push({ x: axis.x, y, ...(size === undefined ? {} : { size }) });
    if (config.type === "combo") {
      const value = config.y2 && Object.hasOwn(row, config.y2) ? kit.number(row[config.y2]) : NaN;
      if (!Number.isFinite(value)) throw new Error(`ChartCard y2 column "${config.y2}" must contain finite numbers.`);
      if (!overlayBuckets.has(axis.x)) overlayBuckets.set(axis.x, []);
      overlayBuckets.get(axis.x)!.push(value);
    }
  }
  const axes = [...new Set([...groups.values()].flatMap((points) => points.map((point) => point.x)))].sort((a, b) =>
    kind === "number" ? Number(a) - Number(b) : kind === "date" ? Date.parse(String(a)) - Date.parse(String(b)) :
      String(a).localeCompare(String(b), "en-US", { numeric: true }));
  const order = new Map(axes.map((x, index) => [x, index]));
  const series = [...groups].sort(([a], [b]) => String(a).localeCompare(String(b), "en-US", { numeric: true }) ||
    (typeof a).localeCompare(typeof b) || (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0)).map(([key, raw]) => {
      let points = [...raw];
      if (!dots) {
        const buckets = new Map<string | number, number[]>();
        for (const point of raw) {
          if (!buckets.has(point.x)) buckets.set(point.x, []);
          buckets.get(point.x)!.push(point.y);
        }
        if (buckets.size > 50) throw new Error(`ChartCard series "${String(key)}" exceeds the 50-point limit (${buckets.size} points after aggregation).`);
        points = [...buckets].map(([x, values]) => ({ x, y: kit.aggregate(values) }));
      }
      return { name: String(key), points: points.sort((a, b) => order.get(a.x)! - order.get(b.x)!) };
    });
  let overlay: CartesianSeries | undefined;
  if (config.type === "combo") {
    if (overlayBuckets.size > 50) throw new Error("ChartCard combo line exceeds the 50-point limit after aggregation.");
    overlay = { name: config.y2!, points: axes.map((x) => ({ x, y: kit.aggregate(overlayBuckets.get(x)!) })) };
  }
  if (config.normalized && series.some((group) => group.points.some((point) => point.y < 0))) throw new Error("normalized charts require non-negative values");
  return { series, axes, kind: kind!, ...(overlay ? { overlay } : {}) };
}
