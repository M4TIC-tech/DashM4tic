/** Normalize before arithmetic to keep large finite coordinates finite. */
export function dkCartesianScale(values: number[], normalized = false) {
  const magnitude = normalized ? 1 : values.reduce((max, value) => Math.max(max, Math.abs(value)), 0) || 1;
  const lo = normalized ? 0 : values.reduce((min, value) => Math.min(min, value / magnitude), 0);
  const hi = normalized ? 100 : values.reduce((max, value) => Math.max(max, value / magnitude), 0);
  const bottom = lo < 0 ? lo * 1.1 : 0;
  const top = hi > 0 ? hi * 1.15 : lo < 0 ? 0 : 1;
  const rough = (top - bottom) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const factor = rough / power;
  const nice = (factor <= 1 ? 1 : factor <= 2 ? 2 : factor <= 2.5 ? 2.5 : factor <= 5 ? 5 : 10) * power;
  const min = normalized ? 0 : Math.floor(bottom / nice) * nice;
  const max = normalized ? 100 : Math.ceil(top / nice) * nice;
  const count = normalized ? 4 : Math.round((max - min) / nice);
  return { magnitude, min, max, ticks: Array.from({ length: count + 1 }, (_, index) => min + index * (max - min) / count) };
}
