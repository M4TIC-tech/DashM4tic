import type { GaugeChartSpec } from "@m4tic/core";
import { escapeHtml } from "./html.js";
import { arcPath, fullRingPath, polarToCartesian, rangeFraction } from "./polar-geometry.js";
import { formatPolarValue } from "./polar-format.js";

export function renderGaugeChart(props: GaugeChartSpec["props"]): string {
  const min = props.min ?? 0, max = props.max, value = props.value;
  if (![min, max, value].every(Number.isFinite) || max <= min || value < min || value > max) throw new Error("GaugeChart requires max > min and value between min and max.");
  const circle = props.variant === "circle", start = circle ? -Math.PI / 2 : Math.PI;
  const sweep = circle ? Math.PI * 2 : Math.PI;
  const fraction = rangeFraction(value, min, max);
  const format = (number: number) => formatPolarValue(number, props.format, props.unit);
  const title = `Gauge: ${props.label === undefined ? "" : `${escapeHtml(props.label)} — `}${format(value)} of ${format(max)}`;
  const track = circle ? fullRingPath(100, 100, 80, 68, start) : arcPath(100, 100, 80, start, start + sweep, 68);
  const segments = [...(props.segments ?? [])].sort((a, b) => a.from - b.from);
  const threshold = segments.map((segment, index) => {
    if (!Number.isFinite(segment.from) || !Number.isFinite(segment.to) || segment.from < min || segment.to > max || segment.from >= segment.to ||
        (index > 0 && segments[index - 1].to > segment.from)) throw new Error("GaugeChart segments must be non-overlapping ranges within min and max.");
    const a = start + rangeFraction(segment.from, min, max) * sweep, b = start + rangeFraction(segment.to, min, max) * sweep;
    return `<path class="dk-polar-fill dk-gauge-threshold dk-polar-tone-${escapeHtml(segment.tone ?? "accent")}" d="${escapeHtml(arcPath(100, 100, 80, a, b, 68))}" fill-rule="evenodd"><title>${escapeHtml(segment.tone ?? "accent")}: ${format(segment.from)}–${format(segment.to)}</title></path>`;
  }).join("");
  const progress = segments.length > 0 || fraction === 0 ? "" : `<path class="dk-polar-fill dk-gauge-value dk-polar-tone-accent" d="${escapeHtml(arcPath(100, 100, 80, start, start + fraction * sweep, 68))}" fill-rule="evenodd"><title>${format(value)}</title></path>`;
  // Text-colored pointer sits inside the ring and points outward without tinting any segment.
  const angle = start + fraction * sweep;
  const marker = segments.length === 0 ? "" : `<path class="dk-gauge-marker" d="${escapeHtml(`M ${polarToCartesian(100, 100, 66, angle)} L ${polarToCartesian(100, 100, 56, angle - 0.08)} L ${polarToCartesian(100, 100, 56, angle + 0.08)} Z`)}"><title>Current value: ${format(value)}</title></path>`;
  const ticks = props.showTicks === false ? "" : [min, min / 2 + max / 2, max].map((number, index) => {
    const angle = start + index / 2 * sweep;
    const d = `M ${polarToCartesian(100, 100, 81, angle)} L ${polarToCartesian(100, 100, 86, angle)}`;
    const position = circle
      ? index === 1 ? 'x="100" y="196" text-anchor="middle"' : `x="${index === 0 ? "96" : "104"}" y="10" text-anchor="${index === 0 ? "end" : "start"}"`
      : index === 1 ? 'x="100" y="10" text-anchor="middle"' : `x="${index === 0 ? "8" : "192"}" y="124" text-anchor="${index === 0 ? "start" : "end"}"`;
    return `<path class="dk-polar-tick" d="${escapeHtml(d)}" fill="none"/><text class="dk-polar-tick-label" ${position}>${format(number)}</text>`;
  }).join("");
  const center = props.showValue === false ? "" : `<text class="dk-radial-value" x="100" y="${circle ? "96" : "82"}" text-anchor="middle">${format(value)}</text>` +
    (props.label === undefined ? "" : `<text class="dk-radial-label" x="100" y="${circle ? "118" : "106"}" text-anchor="middle">${escapeHtml(props.label)}</text>`);
  const legend = segments.length === 0 ? "" : `<ul class="dk-donut-legend dk-polar-legend" aria-label="Gauge thresholds">${segments.map((segment) =>
    `<li class="dk-donut-legend-item"><span class="dk-donut-swatch dk-polar-tone-${escapeHtml(segment.tone ?? "accent")}" aria-hidden="true"></span><span class="dk-donut-legend-label">${escapeHtml(segment.tone ?? "accent")}</span><span class="dk-donut-legend-value">${format(segment.from)}–${format(segment.to)}</span></li>`).join("")}</ul>`;
  return `<div class="dk-card dk-gauge" style="--dk-polar-size: ${escapeHtml(props.size ?? 400)}px;"><div class="dk-polar-plot"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 ${circle ? "200" : "140"}" role="img" aria-label="${title}"><title>${title}</title><path class="dk-polar-track" d="${escapeHtml(track)}" fill-rule="evenodd"/>${threshold}${progress}${marker}${ticks}${center}</svg></div>${legend}</div>`;
}
