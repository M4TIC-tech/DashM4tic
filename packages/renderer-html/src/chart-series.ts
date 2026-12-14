import type { ChartCardSpec } from "@m4tic/core";

export type SeriesChartProps = Extract<ChartCardSpec["props"], { x: string }>;
export type ChartSeries = { name: string; points: { x: string | number; y: number }[] };
const numeric = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/iu;

export function isSeriesReference(props: ChartCardSpec["props"]): props is SeriesChartProps {
  return "x" in props && typeof props.x === "string";
}

function number(value: unknown): number {
  return typeof value === "number" ? value
    : typeof value === "string" && numeric.test(value.trim()) ? Number(value) : NaN;
}

function axisValue(value: unknown): { x: string | number; order: number; kind: "number" | "date" } {
  const numericValue = number(value);
  if (Number.isFinite(numericValue)) return { x: numericValue, order: numericValue, kind: "number" };
  if (value instanceof Date || (typeof value === "string" && /^\d{4}-\d{2}(?:-\d{2}(?:T.+)?)?$/u.test(value))) {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isFinite(date.getTime())) {
      const iso = date.toISOString();
      // Reject normalized invalid dates, such as February 30; offset timestamps use their UTC instant.
      const calendar = typeof value === "string" ? value.slice(0, 10) : undefined;
      const validCalendar = !calendar || !/^\d{4}-\d{2}-\d{2}$/u.test(calendar) ||
        new Date(`${calendar}T00:00:00Z`).toISOString().startsWith(calendar);
      if (validCalendar && (typeof value !== "string" || value.includes("T") || iso.startsWith(value))) {
        return { x: iso, order: date.getTime(), kind: "date" };
      }
    }
  }
  throw new Error("X values must be finite numbers or valid ISO dates/timestamps.");
}

/** Group and aggregate before enforcing the per-series point budget; never mutate source rows. */
export function resolveChartSeries(rows: Record<string, unknown>[], props: SeriesChartProps): ChartSeries[] {
  if (rows.length === 0) throw new Error(`ChartCard dataset is empty: ${props.dataRef}`);
  const groups = new Map<string | number | boolean, Map<number, { x: string | number; values: number[] }>>();
  let kind: "number" | "date" | undefined;
  rows.forEach((row, index) => {
    if (row === null || typeof row !== "object" || Array.isArray(row)) {
      throw new Error(`ChartCard row ${index + 1} must be a record.`);
    }
    let axis: ReturnType<typeof axisValue>;
    try { axis = axisValue(row[props.x]); }
    catch { throw new Error(`ChartCard row ${index + 1}: field "${props.x}" must be a finite number or valid ISO date/time.`); }
    if (kind !== undefined && kind !== axis.kind) throw new Error(`ChartCard X column "${props.x}" mixes numbers and dates.`);
    kind = axis.kind;
    const groupValue = props.seriesBy === undefined ? props.y : row[props.seriesBy];
    if (groupValue === null || groupValue === undefined ||
        !["string", "number", "boolean"].includes(typeof groupValue) ||
        (typeof groupValue === "number" && !Number.isFinite(groupValue))) {
      throw new Error(`ChartCard row ${index + 1}: missing or invalid series field "${props.seriesBy}".`);
    }
    if (!Object.hasOwn(row, props.y)) throw new Error(`ChartCard row ${index + 1}: missing Y field "${props.y}".`);
    const value = props.aggregate === "count" ? 1 : number(row[props.y]);
    if (!Number.isFinite(value)) throw new Error(`ChartCard row ${index + 1}: field "${props.y}" must be a finite number.`);
    const key = groupValue as string | number | boolean;
    let group = groups.get(key);
    if (!group) { group = new Map(); groups.set(key, group); }
    const bucket = group.get(axis.order);
    if (bucket) bucket.values.push(value);
    else group.set(axis.order, { x: axis.x, values: [value] });
  });
  return [...groups].sort(([a], [b]) => String(a).localeCompare(String(b), "en-US", { numeric: true }) ||
    (typeof a).localeCompare(typeof b) || (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0))
    .map(([key, group]) => {
      const name = String(key);
      if (group.size > 50) throw new Error(`ChartCard series "${name}" exceeds the 50-point limit (${group.size} points after aggregation).`);
      const points = [...group].sort(([a], [b]) => a - b).map(([, { x, values }]) => {
        let y: number;
        switch (props.aggregate) {
          case "count": y = values.length; break;
          case "avg": y = values.reduce((sum, value) => sum + value / values.length, 0); break;
          case "min": y = values.reduce((minimum, value) => Math.min(minimum, value), Infinity); break;
          case "max": y = values.reduce((maximum, value) => Math.max(maximum, value), -Infinity); break;
          default: y = values.reduce((sum, value) => sum + value, 0);
        }
        if (!Number.isFinite(y)) throw new Error(`ChartCard aggregate for series "${name}" is not a finite number.`);
        return { x, y };
      });
      return { name, points };
    });
}
