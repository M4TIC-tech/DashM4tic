import { escapeHtml } from "./html.js";

export function renderSparkline(values: number[], tone: "accent" | "success" | "danger" = "accent"): string {
  if (values.length < 2 || values.length > 64 || values.some((value) => !Number.isFinite(value))) throw new Error("Sparkline requires 2–64 finite values.");
  const magnitude = Math.max(...values.map(Math.abs)) || 1;
  const normalized = values.map((value) => value / magnitude);
  const min = Math.min(...normalized), max = Math.max(...normalized), span = max - min;
  const path = normalized.map((value, index) => `${index ? "L" : "M"} ${Number((2 + index / (values.length - 1) * 96).toFixed(6))} ${Number((span === 0 ? 14 : 26 - (value - min) / span * 24).toFixed(6))}`).join(" ");
  return `<svg class="dk-sparkline dk-sparkline-${escapeHtml(tone)}" viewBox="0 0 100 28" preserveAspectRatio="none" width="100%" height="28" aria-hidden="true" focusable="false"><path d="${escapeHtml(path)}" fill="none" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>`;
}
