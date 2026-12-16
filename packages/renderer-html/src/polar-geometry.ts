const turn = Math.PI * 2;

/** SVG coordinates retain the original donut's six-decimal formatting. */
export function polarToCartesian(cx: number, cy: number, radius: number, angle: number): string {
  if (![cx, cy, radius, angle].every(Number.isFinite) || radius < 0) throw new Error("Polar coordinates require finite values and a non-negative radius.");
  const point = [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)];
  if (!point.every(Number.isFinite)) throw new Error("Polar coordinates overflow the finite range.");
  return point.map((value) => Number(value.toFixed(6))).join(" ");
}

/** Two half-arcs per contour avoid SVG's coincident-endpoint full-circle ambiguity. */
export function fullRingPath(cx: number, cy: number, outer: number, inner: number, start = -Math.PI / 2): string {
  if (![outer, inner].every(Number.isFinite) || outer <= 0 || inner < 0 || inner >= outer) throw new Error("Polar radii require 0 <= inner < outer.");
  return (inner === 0 ? [outer] : [outer, inner]).map((radius, index) => {
    const top = polarToCartesian(cx, cy, radius, start);
    const bottom = polarToCartesian(cx, cy, radius, start + Math.PI);
    const sweep = index === 0 ? 1 : 0;
    return `M ${top} A ${radius} ${radius} 0 0 ${sweep} ${bottom} A ${radius} ${radius} 0 0 ${sweep} ${top} Z`;
  }).join(" ");
}

/** Omit inner for an open clockwise arc; supply it for a closed annular/pie segment. */
export function arcPath(cx: number, cy: number, outer: number, start: number, end: number, inner?: number): string {
  if (![cx, cy, outer, start, end].every(Number.isFinite) || outer <= 0 || !Number.isFinite(end - start) || end < start ||
      (inner !== undefined && (!Number.isFinite(inner) || inner < 0 || inner >= outer))) throw new Error("Invalid polar arc geometry.");
  if (end - start >= turn) {
    const ring = fullRingPath(cx, cy, outer, inner ?? 0, start);
    return inner === undefined ? ring.slice(0, -2) : ring;
  }
  if (inner === undefined && end === start) return "";
  const largeArc = end - start > Math.PI ? 1 : 0;
  const outerStart = polarToCartesian(cx, cy, outer, start);
  const outerEnd = polarToCartesian(cx, cy, outer, end);
  const arc = `M ${outerStart} A ${outer} ${outer} 0 ${largeArc} 1 ${outerEnd}`;
  if (inner === undefined) return arc;
  if (inner === 0) return `${arc} L ${cx} ${cy} Z`;
  const innerEnd = polarToCartesian(cx, cy, inner, end);
  const innerStart = polarToCartesian(cx, cy, inner, start);
  return `${arc} L ${innerEnd} A ${inner} ${inner} 0 ${largeArc} 0 ${innerStart} Z`;
}

export function rangeFraction(value: number, min: number, max: number): number {
  if (![value, min, max].every(Number.isFinite) || max <= min) throw new Error("Polar range requires finite values and max > min.");
  const magnitude = Math.max(Math.abs(min), Math.abs(max)) || 1;
  return Math.max(0, Math.min(1, (value / magnitude - min / magnitude) / (max / magnitude - min / magnitude)));
}
