import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { RadarChartSpec, contracts, radarChartContract } from "@m4tic/core";
import { loadBrandById } from "../../mcp-server/src/resources.js";
import { renderRadarChart } from "./radar-chart.js";
import { renderShell } from "./shell.js";
import { radarStylesheet } from "./styles.js";

const base = { axes: ["Revenue", "Profit", "Growth", "Retention", "NPS"], series: [
  { name: "2026", values: [85, 72, 90, 80, 78] }, { name: "2025", values: [72, 66, 75, 78, 70] },
], max: 100 };
const render = (props: Record<string, unknown> = {}) => renderRadarChart(RadarChartSpec.parse({ component: "RadarChart", props: { ...base, ...props } }).props);
const vertices = (html: string) => [...html.matchAll(/<polygon class="dk-radar-series [^"]*" points="([^"]+)"/gu)].map((match) => match[1].split(" ").map((pair) => pair.split(",").map(Number)));

test("radar draws four polygon grid rings, one spoke/axis label per axis, and one polygon per series", () => {
  const html = render();
  const grid = html.match(/<g class="dk-radar-grid">(.*?)<\/g>/u)![1];
  assert.equal((grid.match(/<polygon /gu) ?? []).length, 4);
  assert.equal((grid.match(/<line /gu) ?? []).length, 5);
  assert.equal((html.match(/class="dk-radar-axis-label"/gu) ?? []).length, 5);
  assert.equal(vertices(html).length, 2);
  assert.ok(vertices(html).every((polygon) => polygon.length === 5));
  assert.equal((html.match(/class="dk-radar-point /gu) ?? []).length, 10);
  assert.match(html, /role="img" aria-label="Radar chart: 2026, 2025 — 5 axes"><title>Radar chart: 2026, 2025 — 5 axes<\/title>/u);
});

test("radar coordinates are deterministic, finite, rounded to two decimals, and scale from the observed maximum", () => {
  const props = { axes: ["A", "B", "C", "D"], series: [{ name: "One", values: [100, 50, 0, 25] }] };
  const html = render({ ...props, max: 100 });
  assert.equal(render({ ...props, max: 100 }), html);
  assert.deepEqual(vertices(html)[0], [[200, 48], [276, 200], [200, 200], [162, 200]]);
  for (const pair of html.matchAll(/points="([^"]+)"/gu)) for (const coordinate of pair[1].split(/[ ,]/u)) {
    assert.match(coordinate, /^\d+(?:\.\d{1,2})?$/u);
  }
  assert.doesNotMatch(html, /NaN|undefined|Infinity/u);
});

test("radar ticks and legend are independently optional, including a single-series legend", () => {
  const single = { series: [base.series[0]] };
  assert.equal((render(single).match(/class="dk-radar-tick-label"/gu) ?? []).length, 5);
  assert.equal((render(single).match(/class="dk-donut-legend-item"/gu) ?? []).length, 1);
  assert.doesNotMatch(render({ ...single, showAxisValues: false }), /<text class="dk-radar-tick-label"/u);
  assert.match(render({ ...single, showAxisValues: false }), /<ul class="dk-donut-legend"/u);
  assert.doesNotMatch(render({ showLegend: false }), /<ul|dk-donut-legend-item/u);
  assert.equal((render({ showLegend: false }).match(/class="dk-radar-tick-label"/gu) ?? []).length, 5);
});

test("radar uses the shared categorical palette for all six series, vertices, and legend swatches", () => {
  const html = render({ series: Array.from({ length: 6 }, (_, index) => ({ name: `Series ${index}`, values: Array(5).fill(index + 1) })) });
  for (let index = 0; index < 6; index++) {
    assert.ok(html.includes(`class="dk-radar-series dk-chart-series-${index}"`));
    assert.equal((html.match(new RegExp(`class="dk-radar-point dk-chart-series-${index}"`, "gu")) ?? []).length, 5);
    assert.ok(html.includes(`class="dk-donut-swatch dk-chart-series-${index}"`));
  }
  assert.match(radarStylesheet, /fill: var\(--dk-chart-series-color, var\(--dk-accent\)\); fill-opacity: 0\.2; stroke: var\(--dk-chart-series-color, var\(--dk-accent\)\);/u);
  assert.match(radarStylesheet, /\.dk-radar-card \.dk-donut-swatch \{ background: var\(--dk-chart-series-color, var\(--dk-accent\)\);/u);
});

test("radar auto-scales to nice maxima and formats tick/tooltip values consistently", () => {
  const data = { axes: ["A", "B", "C"], series: [{ name: "One", values: [37, 83, 62] }], max: undefined };
  const html = render(data);
  const ticks = [...html.matchAll(/class="dk-radar-tick-label"[^>]*>([^<]+)<\/text>/gu)].map((match) => match[1]);
  assert.deepEqual(ticks, ["0", "25", "50", "75", "100"]);
  assert.match(render({ ...data, format: "currency" }), />\$100\.00<\/text>/u);
  assert.match(render({ ...data, format: "percent" }), />100%<\/text>/u);
  assert.match(render({ ...data, format: "currency" }), /One — A: \$37\.00, B: \$83\.00, C: \$62\.00/u);
});

test("all-zero, equal-max, subnormal, and large finite radar values keep valid geometry", () => {
  for (const value of [0, Number.MIN_VALUE, 100, Number.MAX_VALUE]) {
    const html = render({ series: [{ name: "One", values: Array(5).fill(value) }], max: value === 100 ? 100 : undefined });
    assert.doesNotMatch(html, /NaN|undefined|Infinity/u);
    assert.equal(vertices(html)[0].length, 5);
    assert.ok(vertices(html)[0].flat().every(Number.isFinite));
    if (value === 0) assert.ok(vertices(html)[0].every(([x, y]) => x === 200 && y === 200));
    if (value === 100) assert.deepEqual(vertices(html)[0][0], [200, 48]);
    assert.equal((html.match(/<polygon points=/gu) ?? []).length, 4);
  }
});

test("radar escapes titles/names/axes and preserves full long labels with bounded ellipsis text", () => {
  const attack = '</title><script>bad()</script><img onerror="bad()">&';
  const axes = [attack, "Operational Efficiency and Platform Reliability", "Customer Acquisition Quality", "Regional Retention", "Long Term NPS", "Market Awareness", "Customer Satisfaction", "Contribution Margin"];
  const html = render({ title: attack, axes, series: [{ name: attack, values: Array(8).fill(80) }] });
  assert.doesNotMatch(html, /<script|<img|onerror="bad/u);
  assert.match(html, /&lt;\/title&gt;&lt;script&gt;/u);
  assert.match(html, /<title>Operational Efficiency and Platform Reliability<\/title>/u);
  assert.match(html, /textLength="\d+\.\d{2}" lengthAdjust="spacingAndGlyphs"/u);
  assert.match(html, /…<\/text>/u);
  assert.equal((html.match(/class="dk-radar-axis-label"/gu) ?? []).length, 8);
  assert.match(html, /class="dk-chart-title">&lt;\/title&gt;/u);
});

test("radar size sets the square viewBox and responsive display limit, defaulting to 400", () => {
  assert.match(render(), /viewBox="0 0 400 400"/u);
  for (const size of [120, 120.5, 640]) {
    const html = render({ size });
    assert.ok(html.includes(`viewBox="0 0 ${size} ${size}"`));
    assert.ok(html.includes(`--dk-radar-size: ${size}px;`));
    assert.doesNotMatch(html, /NaN|undefined|textLength="-/u);
  }
  const compact = render({ size: 120 });
  assert.match(compact, /--dk-radar-tick-size: 8px;/u);
  const topAxis = Number(compact.match(/class="dk-radar-axis-label" x="[^"]+" y="([^"]+)"/u)![1]);
  const topTick = Number([...compact.matchAll(/class="dk-radar-tick-label" x="[^"]+" y="([^"]+)"/gu)].at(-1)![1]);
  assert.ok(topAxis >= 6 && topTick - topAxis >= 12, "compact labels fit above the top tick without colliding");
  assert.match(radarStylesheet, /\.dk-radar \{ width: 100%; height: auto; display: block; \}/u);
});

for (const [mode, background] of [["light", "#F7F7F9"], ["dark", "#09090B"]] as const) {
  test(`${mode} default-brand nested radar renders the categorical palette with no new scripts`, () => {
    const html = renderShell([{ component: "DashboardGrid", props: { children: [{ span: 8, spec: radarChartContract.example }] } }], loadBrandById("default", mode), {});
    assert.ok(html.includes(`--brand-color-background:${background};`));
    ["#8B5CF6", "#00FFFF", "#FF00CC", "#FF9900", "#CCFF33", "#FFFA1C", "#C6A8FF", "#7440DC"].forEach((color, index) => assert.ok(html.includes(`--dk-series-${index}:${color};`)));
    assert.match(html, /class="dk-radar"/u);
    assert.ok(html.includes(radarStylesheet));
    assert.equal((html.match(/<script>/gu) ?? []).length, 1, "only the existing shell sorting script");
  });
}

test("radar additions leave existing component documents byte-identical in both modes", () => {
  const names = ["DataTable", "MetricCard", "ChartCard", "DonutChart", "Leaderboard", "ProgressBar", "MultiRingDonut", "GaugeChart", "RadialProgress"];
  const specs = names.map((name) => contracts.find((contract) => contract.name === name)!.example);
  const fixtures = { "query.revenue_by_region": [{ region: "NA", revenue: 875000 }] };
  for (const [mode, hash] of [["light", "51e164ec57f0105f45ffff64b17fdeab699fa53ecfb5be5cb3be73e266fef720"], ["dark", "2dea4b0b585ede352402884184ba66f5be9869734bd98d60995eb58ea913f86b"]] as const) {
    const html = renderShell(specs, loadBrandById("default", mode), fixtures);
    assert.equal(createHash("sha256").update(html).digest("hex"), hash);
    assert.ok(!html.includes(radarStylesheet));
  }
});
