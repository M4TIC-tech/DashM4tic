import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { GaugeChartSpec } from "@m4tic/core";
import { loadBrandById } from "../../mcp-server/src/resources.js";
import { renderGaugeChart } from "./gauge-chart.js";
import { renderShell } from "./shell.js";
import { polarStylesheet } from "./styles.js";

const segments = [
  { from: 0, to: 60, tone: "success" as const },
  { from: 60, to: 85, tone: "warning" as const },
  { from: 85, to: 100, tone: "danger" as const },
];
const render = (props: Record<string, unknown> = {}) => renderGaugeChart(GaugeChartSpec.parse({
  component: "GaugeChart", props: { value: 83, max: 100, unit: "%", segments, ...props },
}).props);
function cssValue(selector: string, property: string): string {
  const rule = polarStylesheet.split(`${selector} {`)[1]?.split("}")[0];
  assert.ok(rule, `Missing ${selector}`);
  const declaration = rule.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${property}:`));
  assert.ok(declaration, `Missing ${property} in ${selector}`);
  return declaration.slice(property.length + 1).trim();
}
function resolvedColor(html: string, value: string): string {
  const variable = value.match(/^var\((--[\w-]+)(?:,\s*(.+))?\)$/u);
  if (!variable) return value;
  const definition = html.match(new RegExp(`${variable[1]}:([^;]+);`, "u"))?.[1] ?? variable[2];
  assert.ok(definition, `Missing color ${variable[1]}`);
  return resolvedColor(html, definition);
}

for (const [mode, colors] of [
  ["light", ["#CCFF33", "#FF9900", "#FF3333", "#8B5CF6"]],
  ["dark", ["#CCFF33", "#FF9900", "#FF3333", "#8B5CF6"]],
] as const) {
  test(`${mode} gauge segment fills and legend swatches resolve to the exact same palette colors`, () => {
    const ranges = [...segments.slice(0, 2), { from: 85, to: 95, tone: "danger" }, { from: 95, to: 100 }];
    const html = renderShell([{ component: "GaugeChart", props: { value: 83, max: 100, segments: ranges } }], loadBrandById("default", mode), {});
    assert.equal(cssValue(".dk-polar-fill", "fill"), cssValue(".dk-polar-legend .dk-donut-swatch", "background"));
    for (const [index, tone] of ["success", "warning", "danger", "accent"].entries()) {
      assert.ok(html.includes(`class="dk-polar-fill dk-gauge-threshold dk-polar-tone-${tone}"`));
      assert.ok(html.includes(`class="dk-donut-swatch dk-polar-tone-${tone}"`));
      const token = cssValue(`.dk-polar-tone-${tone}`, "--dk-polar-tone").match(/^var\((--[\w-]+)\)$/u)?.[1];
      assert.ok(token);
      assert.equal(token, `--dk-fill-${tone}`);
      assert.equal(resolvedColor(html, `var(${token})`), colors[index]);
    }
  });
}

test("segmented gauges draw full-opacity ranges with no value overlay, blend, or remaining mask", () => {
  for (const variant of ["arc", "circle"]) {
    const html = render({ variant, showTicks: false });
    const paths = html.match(/<path\b[^>]*>/gu) ?? [];
    assert.equal(paths.length, 5, "track + three full segments + pointer");
    assert.doesNotMatch(paths.join(""), /opacity|rgba|dk-gauge-value|mask|filter/u);
    assert.doesNotMatch(polarStylesheet, /opacity|rgba|mix-blend-mode/u);
    assert.equal((html.match(/class="dk-polar-fill dk-gauge-threshold /gu) ?? []).length, 3);
  }
});

test("segmented gauge pointer indicates the value, points outward, and uses the separate text token", () => {
  assert.equal(cssValue(".dk-gauge-marker", "fill"), "var(--dk-text)");
  for (const variant of ["arc", "circle"]) for (const value of [0, 50, 83, 100]) {
    const html = render({ variant, value });
    const path = html.match(/<path class="dk-gauge-marker" d="([^"]+)"><title>Current value: ([^<]+)<\/title>/u);
    assert.ok(path); assert.equal(path[2], `${value}%`);
    const points = path[1].match(/-?\d+(?:\.\d+)?/gu)!.map(Number);
    assert.equal(points.length, 6);
    const angle = variant === "circle" ? -Math.PI / 2 + value / 100 * Math.PI * 2 : Math.PI + value / 100 * Math.PI;
    assert.ok(Math.abs(points[0] - (100 + 66 * Math.cos(angle))) < 0.000001);
    assert.ok(Math.abs(points[1] - (100 + 66 * Math.sin(angle))) < 0.000001);
    assert.ok(Math.hypot(points[0] - 100, points[1] - 100) < 68, "pointer stays separate from colored arcs");
    for (const offset of [2, 4]) assert.ok(Math.abs(Math.hypot(points[offset] - 100, points[offset + 1] - 100) - 56) < 0.000001);
    assert.doesNotMatch(path[1], /NaN|undefined|Infinity/u);
  }
});

test("segment arcs cover their full declared ranges regardless of the current value", () => {
  const thresholdPaths = (value: number) => [...render({ value }).matchAll(/<path class="dk-polar-fill dk-gauge-threshold [^"]+" d="([^"]+)"/gu)].map((match) => match[1]);
  assert.equal(thresholdPaths(0).length, 3);
  assert.deepEqual(thresholdPaths(0), thresholdPaths(83));
  assert.deepEqual(thresholdPaths(83), thresholdPaths(100));
});

test("gauges without segments retain pre-fix HTML bytes, including empty segment arrays", () => {
  const cases = [
    { value: 0, max: 100 }, { value: 83, max: 100, unit: "%", label: "Capacity" },
    { value: 100, max: 100 }, { value: 67, max: 100, format: "percent", variant: "circle", label: "Target attainment" },
    { value: 0, min: -50, max: 50, unit: "pts" },
    { value: 83, max: 100, showTicks: false, showValue: false },
    { value: 83, max: 100, segments: [] },
    { value: 83, max: 100, format: "currency", label: '<Capacity & "usage">' },
  ];
  const hashes = [
    "5605a6978cb9dfb481b08cde17e4dd1d28d19f2869528ac4f9a55ea84e02815b",
    "e6a953583e568514ee39cbcad0b076adf5f31580a152f2f2e686bd1b02183e1b",
    "5331a5460cbf87902fd79ca6c107979396f43cf339e655ff5401806c9949ab6e",
    "21da43613de98066bdc56331a187e2d01bd88ac3b5799f99611929b7ae2332f0",
    "df725bff7613c0c61ba365e5516ba5d1a486d03692996c0f20561e35a6977601",
    "27133b19f7e72414b50e0d0f3f24b175474de56f40451161d0e1a204882193da",
    "e1995cf09ca357c20bcf79fea07f9e0ec0ad9caa56ff140501804e3eb2bc8988",
    "2e26068f3ad1500fae35b266f34cca3b8ae101dcf520182c486006faa78b3dfb",
  ];
  cases.forEach((props, index) => {
    const html = renderGaugeChart(GaugeChartSpec.parse({ component: "GaugeChart", props }).props);
    assert.equal(createHash("sha256").update(html).digest("hex"), hashes[index]);
    assert.doesNotMatch(html, /dk-gauge-marker|dk-polar-legend/u);
  });
});

test("segmented pointers retain escaped value/unit titles and work with a negative minimum", () => {
  const html = render({ min: -50, max: 50, value: -25, unit: '"><script>bad()</script>',
    showValue: false, showTicks: false, segments: [{ from: -50, to: 0, tone: "success" }, { from: 0, to: 50, tone: "danger" }],
  });
  assert.match(html, /class="dk-gauge-marker"/u);
  assert.match(html, /Current value: -25 &quot;&gt;&lt;script&gt;bad\(\)&lt;\/script&gt;/u);
  assert.doesNotMatch(html, /<script|<text|NaN|undefined/u);
});
