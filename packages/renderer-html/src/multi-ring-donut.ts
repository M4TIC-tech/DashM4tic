import type { MultiRingDonutSpec } from "@m4tic/core";
import { escapeHtml } from "./html.js";
import { arcPath, fullRingPath } from "./polar-geometry.js";
import { formatPolarValue } from "./polar-format.js";

/** As with DonutChart, zero/empty defensive inputs show tracks; schemas require positive segments. */
export function renderMultiRingDonut(props: MultiRingDonutSpec["props"]): string {
  if (props.rings.length > 4 || props.rings.some((ring) => ring.segments.length > 6)) throw new Error("MultiRingDonut supports up to 4 rings with up to 6 segments each.");
  const rings = props.rings.length ? props.rings : [{ label: "No data", segments: [] }];
  const colors = new Map<string, number>();
  const hints = new Map<string, string[]>();
  const gap = 44 * 0.02;
  const thickness = (44 - 18 - gap * (rings.length - 1)) / rings.length;
  const ringNames = rings.map((ring, index) => ring.label ?? `Ring ${index + 1}`);
  const format = (value: number) => formatPolarValue(value, props.format);
  const models = rings.map((ring, index) => ring.segments.map((segment) => {
    if (!colors.has(segment.label)) colors.set(segment.label, colors.size % 8);
    const value = Number.isFinite(segment.value) && segment.value > 0 ? segment.value : 0;
    if (!hints.has(segment.label)) hints.set(segment.label, []);
    hints.get(segment.label)!.push(`${escapeHtml(ringNames[index])}: ${format(value)}`);
    return { label: segment.label, value, color: colors.get(segment.label)! };
  }));
  const paths = models.map((points, index) => {
    const outer = 44 - index * (thickness + gap), inner = outer - thickness;
    const maximum = points.reduce((max, point) => Math.max(max, point.value), 0);
    const slices = points.map((point) => ({ ...point, weight: maximum > 0 ? point.value / maximum : 0 })).filter((point) => point.weight > 0);
    const total = slices.reduce((sum, point) => sum + point.weight, 0);
    let angle = -Math.PI / 2;
    const segments = slices.length === 0 ? `<path class="dk-polar-track" d="${escapeHtml(fullRingPath(50, 50, outer, inner))}" fill-rule="evenodd"><title>No positive data</title></path>`
      : slices.map((point, segmentIndex) => {
        const end = segmentIndex === slices.length - 1 ? -Math.PI / 2 + Math.PI * 2 : angle + point.weight / total * Math.PI * 2;
        const d = arcPath(50, 50, outer, angle, end, inner); angle = end;
        return `<path class="dk-polar-segment dk-chart-series-${escapeHtml(point.color)}" data-segment-label="${escapeHtml(point.label)}" d="${escapeHtml(d)}" fill-rule="evenodd"><title>${escapeHtml(ringNames[index])} — ${escapeHtml(point.label)}: ${format(point.value)}</title></path>`;
      }).join("");
    return `<g data-ring-index="${escapeHtml(index)}" aria-label="${escapeHtml(ringNames[index])}"><title>${escapeHtml(ringNames[index])}</title>${segments}</g>`;
  }).join("");
  const legend = props.legendMode === "perRing" ? models.map((points, index) =>
    `<section class="dk-polar-ring-legend" aria-label="${escapeHtml(ringNames[index])}"><h3 class="dk-chart-title">${escapeHtml(ringNames[index])}</h3><ul class="dk-donut-legend" aria-label="${escapeHtml(ringNames[index])} segments">${points.map((point) =>
      `<li class="dk-donut-legend-item"><span class="dk-donut-swatch dk-chart-series-${escapeHtml(point.color)}" aria-hidden="true"></span><span class="dk-donut-legend-label" title="${escapeHtml(point.label)}">${escapeHtml(point.label)}</span><span class="dk-donut-legend-value">${format(point.value)}</span></li>`).join("")}</ul></section>`,
  ).join("") : `<ul class="dk-donut-legend" aria-label="Shared ring segments">${[...colors].map(([label, color]) =>
    `<li class="dk-donut-legend-item"><span class="dk-donut-swatch dk-chart-series-${escapeHtml(color)}" aria-hidden="true"></span><span class="dk-polar-legend-copy"><span class="dk-donut-legend-label" title="${escapeHtml(label)}">${escapeHtml(label)}</span><span class="dk-polar-ring-hints">${hints.get(label)!.join("; ")}</span></span></li>`).join("")}</ul>`;
  const center = (props.centerValue === undefined ? "" : `<text class="dk-radial-value" x="50" y="48" text-anchor="middle">${escapeHtml(props.centerValue)}</text>`) +
    (props.centerLabel === undefined ? "" : `<text class="dk-radial-label" x="50" y="${props.centerValue === undefined ? "51" : "56"}" text-anchor="middle">${escapeHtml(props.centerLabel)}</text>`);
  const name = `Multi-ring distribution${props.centerLabel === undefined ? "" : `: ${props.centerLabel}`}${props.centerValue === undefined ? "" : ` — ${props.centerValue}`}`;
  return `<div class="dk-card dk-multi-ring" style="--dk-polar-size: ${escapeHtml(props.size ?? 400)}px;"><div class="dk-polar-plot"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img" aria-label="${escapeHtml(name)}"><title>${escapeHtml(name)}</title>${paths}${center}</svg></div>${legend}</div>`;
}
