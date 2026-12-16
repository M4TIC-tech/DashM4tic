import type { RadialProgressSpec } from "@m4tic/core";
import { escapeHtml } from "./html.js";
import { arcPath, fullRingPath, rangeFraction } from "./polar-geometry.js";
import { formatPolarValue } from "./polar-format.js";

export function renderRadialProgress(props: RadialProgressSpec["props"]): string {
  const max = props.max ?? 100, thickness = props.thickness ?? 4.4;
  if (!Number.isFinite(props.value) || !Number.isFinite(max) || max <= 0 || props.value < 0 || props.value > max) throw new Error("RadialProgress value must be between 0 and max, with max > 0.");
  if (!Number.isFinite(thickness) || thickness <= 0 || thickness >= 44) throw new Error("RadialProgress thickness must be between 0 and 44 SVG units.");
  const inner = 44 - thickness, fraction = rangeFraction(props.value, 0, max);
  const display = formatPolarValue(props.value, "number", props.unit ?? "%");
  const title = `Radial progress: ${props.label === undefined ? "" : `${escapeHtml(props.label)} — `}${display} of ${formatPolarValue(max, "number", props.unit ?? "%")}`;
  const progress = fraction === 0 ? "" : `<path class="dk-polar-fill dk-radial-progress-value" d="${escapeHtml(arcPath(50, 50, 44, -Math.PI / 2, -Math.PI / 2 + fraction * Math.PI * 2, inner))}" fill-rule="evenodd"/>`;
  return `<div class="dk-card dk-radial-progress dk-polar-tone-${escapeHtml(props.tone ?? "accent")}" style="--dk-polar-size: ${escapeHtml(props.size ?? 400)}px;"><div class="dk-polar-plot"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img" aria-label="${title}"><title>${title}</title><path class="dk-polar-track" d="${escapeHtml(fullRingPath(50, 50, 44, inner))}" fill-rule="evenodd"/>${progress}<text class="dk-radial-value" x="50" y="${props.label === undefined ? "53" : "48"}" text-anchor="middle">${display}</text>${props.label === undefined ? "" : `<text class="dk-radial-label" x="50" y="57" text-anchor="middle">${escapeHtml(props.label)}</text>`}</svg></div></div>`;
}
