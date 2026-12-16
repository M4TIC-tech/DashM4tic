import assert from "node:assert/strict";
import { test } from "node:test";
import { DonutChartSpec, MultiRingDonutSpec, GaugeChartSpec, RadialProgressSpec, contracts, validateSpec } from "@m4tic/core";
import { loadBrandById } from "../../mcp-server/src/resources.js";
import { renderMultiRingDonut } from "./multi-ring-donut.js";
import { renderGaugeChart } from "./gauge-chart.js";
import { renderRadialProgress } from "./radial-progress.js";
import { renderShell } from "./shell.js";
import { polarStylesheet } from "./styles.js";

const segments = [{ label: "Direct", value: 60 }, { label: "Partner", value: 40 }];
const multi = { component: "MultiRingDonut" as const, props: { rings: [
  { label: "Current", segments }, { label: "Previous", segments: [{ label: "Partner", value: 55 }, { label: "Direct", value: 45 }] },
], centerLabel: "Total", centerValue: "$1.2M" } };
const gauge = { component: "GaugeChart" as const, props: { value: 83, max: 100, label: "Capacity", unit: "%" } };
const radial = { component: "RadialProgress" as const, props: { value: 75, label: "Target" } };
const renderMulti = (props = {}) => renderMultiRingDonut(MultiRingDonutSpec.parse({ ...multi, props: { ...multi.props, ...props } }).props);
const renderGauge = (props = {}) => renderGaugeChart(GaugeChartSpec.parse({ ...gauge, props: { ...gauge.props, ...props } }).props);
const renderRadial = (props = {}) => renderRadialProgress(RadialProgressSpec.parse({ ...radial, props: { ...radial.props, ...props } }).props);
function validPaths(html: string) {
  assert.doesNotMatch(html, /<circle\b|stroke-dasharray|pathLength|<script/u);
  const paths = [...html.matchAll(/<path\b[^>]*\bd="([^"]*)"/gu)].map((match) => match[1]);
  assert.ok(paths.length > 0);
  for (const path of paths) { assert.ok(path.startsWith("M ")); assert.doesNotMatch(path, /NaN|undefined|Infinity/u); }
  assert.match(html, /role="img" aria-label="[^"]+"><title>[^<]+<\/title>/u);
  return paths;
}

test("new polar contracts and grid alternatives are additive and their examples validate", () => {
  for (const name of ["MultiRingDonut", "GaugeChart", "RadialProgress"]) {
    const contract = contracts.find((entry) => entry.name === name);
    assert.ok(contract); assert.ok(contract.spec.safeParse(contract.example).success);
  }
  assert.equal(validateSpec([{ component: "DashboardGrid", props: { children: [multi, gauge, radial].map((spec) => ({ span: 4, spec })) } }], { id: "test" }).ok, true);
});

test("multi-ring schemas accept 1–4 rings and 2–6 positive segments with both legend modes", () => {
  for (let count = 1; count <= 4; count++) for (const points of [2, 6]) for (const legendMode of ["shared", "perRing"]) {
    assert.ok(MultiRingDonutSpec.safeParse({ component: "MultiRingDonut", props: { rings: Array.from({ length: count }, () => ({ segments: Array.from({ length: points }, (_, i) => ({ label: String(i), value: i + 1 })) })), legendMode } }).success);
  }
  for (const rings of [[], Array(5).fill({ segments }), [{ segments: [] }], [{ segments: [segments[0]] }], [{ segments: Array(7).fill(segments[0]) }], [{ segments: [{ label: "A", value: 0 }, segments[0]] }]]) {
    assert.equal(MultiRingDonutSpec.safeParse({ component: "MultiRingDonut", props: { rings } }).success, false);
  }
});

test("multi-ring geometry is concentric, outermost first, with a radial gap and stable label colors", () => {
  const html = renderMulti();
  const paths = validPaths(html);
  assert.equal(paths.length, 4);
  const outerRadii = paths.map((path) => Number(path.match(/ A ([\d.]+)/u)![1]));
  assert.equal(outerRadii[0], 44); assert.equal(outerRadii[1], 44);
  assert.ok(outerRadii[2] < outerRadii[1]);
  const firstInner = Number(paths[0].match(/ L [\d.]+ [\d.]+ A ([\d.]+)/u)![1]);
  assert.ok(Math.abs(firstInner - outerRadii[2] - 0.88) < 1e-10);
  const direct = [...html.matchAll(/class="dk-polar-segment dk-chart-series-(\d+)" data-segment-label="Direct"/gu)];
  assert.equal(direct.length, 2); assert.equal(direct[0][1], direct[1][1]);
  assert.match(html, /<text class="dk-radial-label"[^>]*>Total<\/text>/u);
  assert.match(html, /<text class="dk-radial-value"[^>]*>\$1\.2M<\/text>/u);
});

test("shared legends list unique labels with ring hints; perRing legends retain each ring's values", () => {
  const shared = renderMulti();
  assert.equal((shared.match(/class="dk-donut-legend-item"/gu) ?? []).length, 2);
  assert.match(shared, /Current: 60; Previous: 45/u);
  assert.match(shared, /aria-label="Shared ring segments"/u);
  const grouped = renderMulti({ legendMode: "perRing", format: "percent" });
  assert.equal((grouped.match(/class="dk-polar-ring-legend"/gu) ?? []).length, 2);
  assert.equal((grouped.match(/class="dk-donut-legend-item"/gu) ?? []).length, 4);
  assert.match(grouped, /aria-label="Current segments"/u);
  assert.match(grouped, />60%<\/span>/u);
});

test("multi-ring palette cycles after eight unique labels without changing repeated-label assignments", () => {
  const rings = Array.from({ length: 4 }, (_, r) => ({ segments: Array.from({ length: 3 }, (_, i) => ({ label: `Label ${r * 3 + i}`, value: i + 1 })) }));
  const html = renderMulti({ rings });
  const colors = [...html.matchAll(/class="dk-polar-segment dk-chart-series-(\d+)"/gu)].map((match) => Number(match[1]));
  assert.deepEqual(colors, Array.from({ length: 12 }, (_, i) => i % 8));
});

test("defensive empty/zero multi-rings show neutral tracks and keep every path finite", () => {
  const parsed = MultiRingDonutSpec.parse(multi).props;
  for (const rings of [[], [{ segments: [] }], [{ segments: [{ label: "A", value: 0 }, { label: "B", value: 0 }] }],
    [{ segments: [{ label: "A", value: Number.MAX_VALUE }, { label: "B", value: Number.MAX_VALUE }] }]]) {
    const html = renderMultiRingDonut({ ...parsed, rings }); validPaths(html);
    assert.doesNotMatch(html, /NaN|undefined|Infinity/u);
    if (rings.length === 0 || rings[0].segments.every((point) => point.value === 0)) assert.match(html, /class="dk-polar-track"/u);
  }
});

test("multi-ring labels, center text, legends, and SVG attributes are escaped", () => {
  const attack = '</title><script>evil()</script><img src=x onerror="evil()">&';
  const html = renderMulti({ centerLabel: attack, centerValue: attack, rings: [{ label: attack, segments: [{ label: attack, value: 1 }, { label: "B", value: 2 }] }] });
  validPaths(html); assert.match(html, /&lt;\/title&gt;&lt;script&gt;/u);
  assert.doesNotMatch(html, /<script|<img|onerror="evil/u);
});

test("gauge schemas reject out-of-range values and invalid or overlapping thresholds", () => {
  for (const props of [{ value: -1 }, { value: 101 }, { max: 0 }, { min: 100 },
    { segments: [{ from: 0, to: 101 }] }, { segments: [{ from: 80, to: 50 }] },
    { segments: [{ from: 0, to: 60 }, { from: 50, to: 100 }] }]) {
    assert.equal(GaugeChartSpec.safeParse({ ...gauge, props: { ...gauge.props, ...props } }).success, false);
  }
  assert.ok(GaugeChartSpec.safeParse({ ...gauge, props: { value: -25, min: -50, max: 50 } }).success);
});

test("semicircle/circle gauges draw valid value arcs, ticks, accessible value/unit text, and full rings", () => {
  for (const variant of ["arc", "circle"]) {
    const html = renderGauge({ variant }); validPaths(html);
    assert.match(html, new RegExp(`viewBox="0 0 200 ${variant === "circle" ? "200" : "140"}"`, "u"));
    assert.match(html, /Gauge: Capacity — 83% of 100%/u);
    assert.equal((html.match(/class="dk-polar-tick"/gu) ?? []).length, 3);
    assert.match(html, /class="dk-gauge-value|dk-gauge-value dk-polar-tone-accent/u);
  }
  const complete = renderGauge({ variant: "circle", value: 100, showTicks: false });
  assert.equal((validPaths(complete)[1].match(/ A /gu) ?? []).length, 4);
  assert.doesNotMatch(renderGauge({ value: 0 }), /dk-gauge-value dk-polar-tone/u);
});

test("gauge negative minima and extreme finite ranges scale without overflow", () => {
  validPaths(renderGauge({ value: -25, min: -50, max: 50, unit: "pts" }));
  assert.match(renderGauge({ value: -25, min: -50, max: 50, unit: "pts" }), /-25 pts of 50 pts/u);
  const html = renderGauge({ value: 0, min: -Number.MAX_VALUE, max: Number.MAX_VALUE });
  validPaths(html); assert.doesNotMatch(html, /NaN|undefined|Infinity/u);
});

test("gauge thresholds have semantic arcs and labeled range legends", () => {
  const html = renderGauge({ segments: [{ from: 0, to: 60, tone: "success" }, { from: 60, to: 85, tone: "warning" }, { from: 85, to: 100, tone: "danger" }] });
  validPaths(html);
  assert.equal((html.match(/class="dk-polar-fill dk-gauge-threshold /gu) ?? []).length, 3);
  assert.equal((html.match(/class="dk-polar-fill dk-gauge-value-segment /gu) ?? []).length, 0);
  assert.match(html, /class="dk-gauge-marker"/u);
  assert.match(html, /aria-label="Gauge thresholds"/u);
  assert.match(html, />0%–60%<\/span>/u); assert.match(html, />warning<\/span>/u);
});

test("gauge value/tick switches, percent/currency formatting, and hostile labels/units are supported", () => {
  const hidden = renderGauge({ showTicks: false, showValue: false });
  assert.doesNotMatch(hidden, /<text/u); assert.match(hidden, /Gauge: Capacity — 83% of 100%/u);
  assert.doesNotMatch(renderGauge({ format: "percent" }), /83%%/u);
  assert.match(renderGauge({ format: "currency", unit: "USD" }), /\$83\.00 USD/u);
  const attack = '"><script>evil()</script>&';
  const html = renderGauge({ label: attack, unit: attack }); validPaths(html);
  assert.doesNotMatch(html, /<script|onerror=/u); assert.match(html, /&quot;&gt;&lt;script&gt;/u);
});

test("radial schemas reject negative/over-max values and invalid maxima or thickness", () => {
  for (const props of [{ value: -1 }, { value: 101 }, { max: 0 }, { thickness: 0 }, { thickness: 44 }, { tone: "blue" }]) {
    assert.equal(RadialProgressSpec.safeParse({ ...radial, props: { ...radial.props, ...props } }).success, false);
  }
});

test("radial progress draws 0/mid/full rings correctly and supports custom thickness and raw units", () => {
  for (const value of [0, 50, 100]) {
    const html = renderRadial({ value });
    assert.equal(validPaths(html).length, value === 0 ? 1 : 2);
    assert.match(html, new RegExp(`>${value}%<\\/text>`, "u"));
    assert.doesNotMatch(html, /dk-polar-tick|dk-gauge-threshold/u);
  }
  assert.equal((validPaths(renderRadial({ value: 100 }))[1].match(/ A /gu) ?? []).length, 4);
  assert.match(renderRadial({ thickness: 10 }), /A 34 34/u);
  assert.match(renderRadial({ value: 10, max: 20, unit: "pts" }), />10 pts<\/text>/u);
});

test("all radial tones use semantic fill tokens, with escaped label and unit text", () => {
  for (const tone of ["accent", "success", "warning", "danger"]) assert.match(renderRadial({ tone }), new RegExp(`dk-polar-tone-${tone}`, "u"));
  for (const token of ["--dk-fill-accent", "--dk-fill-success", "--dk-fill-warning", "--dk-fill-danger"]) assert.ok(polarStylesheet.includes(token));
  assert.doesNotMatch(polarStylesheet, /#[a-f\d]{3,8}\b/iu);
  const html = renderRadial({ label: '<img onerror="evil()">', unit: '"><script>evil</script>' });
  validPaths(html); assert.doesNotMatch(html, /<img|<script/u); assert.match(html, /&lt;img/u);
});

for (const [mode, bg] of [["light", "#F7F7F9"], ["dark", "#09090B"]] as const) {
  test(`${mode} default-brand polar components emit the expected palette without new client scripts`, () => {
    const specs = [{ component: "DonutChart", props: { data: segments, variant: "pie" } }, multi, gauge, radial];
    const brand = loadBrandById("default", mode);
    for (const spec of specs) {
      const html = renderShell([spec], brand, {});
      assert.ok(html.includes(`--brand-color-background:${bg};`));
      assert.match(html, /--brand-color-accent:#8B5CF6;/u);
      assert.match(html, /--dk-series-7:#7440DC;/u);
      assert.match(html, /role="img"/u);
      assert.equal((html.match(/<script>/gu) ?? []).length, 1, "only the existing shell sorting script is present");
      assert.doesNotMatch(html, /data-dk-chart-interactive|id="dk-datasets"/u);
    }
  });
}
