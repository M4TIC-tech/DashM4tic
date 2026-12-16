import { escapeHtml, formatValue } from "./html.js";

export type PolarTone = "accent" | "success" | "warning" | "danger";
export type PolarFormat = "number" | "currency" | "percent";

/** Units suffix raw values; percent formatting follows existing MetricCard semantics. */
export function formatPolarValue(value: number, format: PolarFormat = "number", unit?: string): string {
  const text = format === "percent"
    ? escapeHtml(`${value.toLocaleString("en-US", { maximumFractionDigits: 2 })}%`)
    : formatValue(value, format);
  if (!unit || (format === "percent" && unit === "%")) return text;
  const gap = /^[%°\s]/u.test(unit) ? "" : " ";
  return text + escapeHtml(gap + unit);
}
