import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { ChartCardSpec } from "@m4tic/core";
import { loadBrandById } from "../../mcp-server/src/resources.js";
import { renderShell } from "./shell.js";
import { dkResolveCartesian } from "./chart-cartesian-data.js";
import { dkCartesianBands } from "./chart-cartesian-bands.js";
import type { CartesianConfig } from "./chart-cartesian-types.js";
import type { ControlDatasets } from "./chart-controls-svg.js";

const rows = [
  { date: "2026-02-01", country: "A", revenue: 30, profit: 6, spend: 3, customers: 9 },
  { date: "2026-01-01", country: "B", revenue: 20, profit: 4, spend: 2, customers: 4 },
  { date: "2026-01-01", country: "A", revenue: 10, profit: 2, spend: 1, customers: 1 },
  { date: "2026-01-01", country: "A", revenue: 5, profit: 1, spend: 1.5, customers: 2 },
];
const base = { type: "area", dataRef: "sales", x: "date", y: "revenue", seriesBy: "country", showLabels: false };
function render(overrides: Record<string, unknown> = {}, data: Record<string, unknown>[] = rows, mode: "light" | "dark" = "dark") {
  return renderShell([{ component: "ChartCard", props: { ...base, ...overrides } }], loadBrandById("default", mode), { sales: data });
}
function config(overrides: Partial<CartesianConfig> = {}): CartesianConfig { return { ...base, type: "area", ...overrides }; }
const decode = (text: string) => text.replace(/&(amp|lt|gt|quot);/gu, (_, entity: string) => ({ amp: "&", lt: "<", gt: ">", quot: '"' } as Record<string, string>)[entity]);
function controls(html: string) {
  const svg = html.match(/data-dk-chart-canvas>([\s\S]*?)<\/div>/u)?.[1];
  const json = html.match(/id="dk-datasets">([\s\S]*?)<\/script>/u)?.[1];
  const raw = html.match(/data-dk-config="([^"]*)"/u)?.[1];
  const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gu)].find((match) => match[1].includes("function dkRenderChartSvg"))?.[1];
  assert.ok(svg && json && raw && script);
  const context: Record<string, unknown> = {};
  runInNewContext(script, context);
  Object.defineProperty(context, "document", { get() { throw new Error("Pure SVG function accessed DOM"); } });
  return { svg, config: JSON.parse(decode(raw)) as CartesianConfig, datasets: JSON.parse(json).datasets as ControlDatasets,
    draw: context.dkRenderChartSvg as (config: CartesianConfig, data: ControlDatasets) => string, script };
}

test("series schemas add types/modifiers with concise invalid-combination errors", () => {
  for (const props of [base, { ...base, type: "combo", y2: "profit" }, { ...base, type: "scatter", x: "spend" },
    { ...base, type: "bubble", x: "spend", sizeKey: "customers" }, { ...base, type: "bar", stacked: true, normalized: true, orientation: "horizontal" }]) {
    assert.equal(ChartCardSpec.safeParse({ component: "ChartCard", props }).success, true);
  }
  for (const [overrides, message] of [
    [{ normalized: true }, "normalized requires stacked"], [{ orientation: "horizontal" }, "orientation is supported only for bar"],
    [{ type: "combo" }, "combo requires y2"], [{ y2: "profit" }, "y2 is supported only for combo"],
    [{ type: "bubble" }, "bubble requires sizeKey"], [{ sizeKey: "customers" }, "sizeKey is supported only for bubble"],
    [{ type: "line", stacked: true }, "stacked is supported only for bar/area"],
    [{ type: "scatter", controls: true }, "controls are not supported for scatter/bubble in this release"],
    [{ type: "bubble", sizeKey: "customers", controls: true }, "controls are not supported for scatter/bubble in this release"],
  ] as const) {
    const result = ChartCardSpec.safeParse({ component: "ChartCard", props: { ...base, ...overrides } });
    assert.equal(result.success, false, JSON.stringify(overrides));
    if (!result.success) assert.ok(JSON.stringify(result.error.issues).includes(message));
  }
  const result = ChartCardSpec.parse({ component: "ChartCard", props: { dataRef: "sales", x: "date", y: "revenue" } });
  assert.equal(result.props.type, "bar");
  assert.equal(ChartCardSpec.safeParse({ component: "ChartCard", props: { type: "area", data: [{ label: "A", value: 1 }] } }).success, false);
});

test("area and stacked area render palette-colored closed bands with a separate top stroke", () => {
  for (const stacked of [false, true]) {
    const html = render({ stacked });
    assert.equal((html.match(/<path class="dk-chart-area"/gu) ?? []).length, 2);
    assert.equal((html.match(/<path class="dk-chart-line dk-chart-series-line"/gu) ?? []).length, 2);
    assert.match(html, /data-chart-type="area"/u);
    assert.match(html, /dk-chart-series-0/u); assert.match(html, /dk-chart-series-1/u);
    for (const path of html.matchAll(/<path[^>]+d="([^"]+)"/gu)) {
      assert.doesNotMatch(path[1], /NaN|undefined|Infinity/u);
      if (path[0].includes("dk-chart-area")) assert.ok(path[1].endsWith("Z"));
    }
  }
});

test("stacks aggregate duplicates, align missing X values, and separate positive/negative baselines", () => {
  const model = dkResolveCartesian(config({ stacked: true }), rows);
  assert.deepEqual(model.axes, ["2026-01-01T00:00:00.000Z", "2026-02-01T00:00:00.000Z"]);
  const bands = dkCartesianBands(config({ stacked: true }), model);
  assert.deepEqual(bands.map((group) => group.points.map((point) => [point.from, point.to])), [[[0, 15], [0, 30]], [[15, 35], [30, 30]]]);
  const negative = dkCartesianBands(config({ stacked: true }), dkResolveCartesian(config(), rows.map((row) => ({ ...row, revenue: row.country === "B" ? -20 : row.revenue }))));
  assert.equal(negative[1].points[0].from, 0); assert.equal(negative[1].points[0].to, -20);
  assert.equal((render({ type: "bar", stacked: true }).match(/<rect /gu) ?? []).length, 4);
});

test("normalized bars reach 100%, handle zero totals, and default segment labels off", () => {
  const c = config({ type: "bar", stacked: true, normalized: true });
  const bands = dkCartesianBands(c, dkResolveCartesian(c, rows));
  assert.ok(Math.abs(bands[1].points[0].to - 100) < 1e-10);
  assert.equal(bands[0].points[1].to, 100);
  const html = render({ type: "bar", stacked: true, normalized: true, showLabels: undefined });
  assert.match(html, />100%<\/text>/u);
  assert.doesNotMatch(html, /<text class="dk-chart-data-label"/u);
  assert.match(render({ type: "bar", stacked: true, normalized: true, showLabels: true }), /<text class="dk-chart-data-label"/u);
  const zero = render({ type: "bar", stacked: true, normalized: true }, rows.map((row) => ({ ...row, revenue: 0 })));
  assert.doesNotMatch(zero.slice(zero.indexOf("<svg"), zero.lastIndexOf("</svg>") + 6), /NaN|Infinity/u);
  assert.throws(() => render({ type: "bar", stacked: true, normalized: true }, [{ date: 1, country: "A", revenue: -1 }]), /non-negative/u);
});

test("horizontal grouped, stacked, and normalized bars use category labels and horizontal numeric ticks", () => {
  for (const variant of [{}, { stacked: true }, { stacked: true, normalized: true }]) {
    const html = render({ type: "bar", x: "country", seriesBy: undefined, orientation: "horizontal", ...variant });
    assert.equal((html.match(/<rect /gu) ?? []).length, 2);
    assert.equal((html.match(/class="dk-chart-label dk-chart-category-label"/gu) ?? []).length, 2);
    assert.match(html, />A<\/text>/u); assert.match(html, />B<\/text>/u);
    assert.doesNotMatch(html, /dk-chart-type-toggle|<text[^>]+class="dk-chart-label dk-chart-x-label/u);
  }
});

test("combo aggregates one y2 line across all rows and includes it in shared scale and legend", () => {
  const c = config({ type: "combo", y2: "profit" });
  const model = dkResolveCartesian(c, rows);
  assert.deepEqual(model.overlay?.points.map((point) => point.y), [7, 6]);
  const html = render(c);
  assert.equal((html.match(/<rect /gu) ?? []).length, 3);
  assert.equal((html.match(/class="dk-chart-line dk-chart-series-line dk-cartesian-line"/gu) ?? []).length, 1);
  assert.match(html, /class="dk-chart-series-2" data-dk-series="profit"/u);
  assert.match(html, /profit — 2026-01-01: 7/u);
  assert.notEqual(render({ type: "combo", y2: "profit" }, rows.map((row) => ({ ...row, profit: row.profit * 1000 }))), html);
});

test("stacked bar slots do not overlap on uneven numeric X, and horizontal labels can be enabled", () => {
  const html = render({ type: "bar", stacked: true }, [1, 1.1, 100].map((date) => ({ date, country: "A", revenue: 5 })));
  const rects = [...html.matchAll(/<rect [^>]*x="([\d.]+)%"[^>]*width="([\d.]+)%"/gu)].map((match) => ({ x: Number(match[1]), width: Number(match[2]) }));
  assert.equal(rects.length, 3);
  for (let index = 1; index < rects.length; index++) assert.ok(rects[index].x > rects[index - 1].x + rects[index - 1].width);
  assert.match(render({ type: "bar", orientation: "horizontal", x: "country", showLabels: true }), /<text class="dk-chart-data-label"/u);
});

test("new resolution rejects invalid dates, nonnumeric Y, and missing series values without mutation", () => {
  const before = JSON.stringify(rows);
  for (const date of ["2026-02-30", "2026-99-99"]) assert.throws(() => render({}, [{ date, country: "A", revenue: 1 }]), /valid ISO/u);
  assert.throws(() => render({}, [{ date: 1, country: "A", revenue: "bad" }]), /finite numbers/u);
  assert.throws(() => render({}, [{ date: 1, revenue: 1 }]), /series column/u);
  assert.equal(JSON.stringify(rows), before);
});

test("scatter retains duplicate numeric points without aggregation; bubble scales sizes from 2 to 12", () => {
  const scatter = config({ type: "scatter", x: "spend", aggregate: "count" });
  assert.equal(dkResolveCartesian(scatter, rows).series.flatMap((group) => group.points).length, 4);
  assert.equal((render(scatter).match(/<circle /gu) ?? []).length, 4);
  const bubble = render({ type: "bubble", x: "spend", sizeKey: "customers" });
  const radii = [...bubble.matchAll(/<circle[^>]+r="([\d.]+)"/gu)].map((match) => Number(match[1]));
  assert.equal(radii.length, 4); assert.equal(Math.min(...radii), 2); assert.equal(Math.max(...radii), 12);
  assert.match(bubble, /customers: 9/u);
  assert.throws(() => render({ type: "scatter" }), /numeric x and y/u);
  assert.throws(() => render({ type: "bubble", x: "spend", sizeKey: "missing" }), /sizeKey/u);
  assert.throws(() => render({ type: "combo", y2: "missing" }), /y2 column/u);
});

test("per-type budgets are explicit and apply after aggregation only for non-dot charts", () => {
  for (const [type, count, message] of [["scatter", 200, "scatter supports up to 200 points"], ["bubble", 100, "bubble supports up to 100 points"]] as const) {
    const data = Array.from({ length: count }, (_, i) => ({ date: i, revenue: i, country: "A", customers: i }));
    const props = { type, ...(type === "bubble" ? { sizeKey: "customers" } : {}) };
    assert.doesNotThrow(() => render(props, data));
    assert.throws(() => render(props, [...data, data[0]]), (error) => error instanceof Error && error.message === message);
  }
  const many = Array.from({ length: 51 }, (_, date) => ({ date, revenue: 1, country: "A" }));
  for (const type of ["line", "bar", "area"]) {
    assert.throws(() => render({ type }, many), /50-point limit/u);
    assert.doesNotThrow(() => render({ type }, many.map((row) => ({ ...row, date: 1 }))));
  }
});

for (const variant of [{ type: "area" }, { type: "area", stacked: true }, { type: "bar", stacked: true },
  { type: "bar", stacked: true, normalized: true }, { type: "bar", orientation: "horizontal", x: "country" },
  { type: "bar", orientation: "horizontal", stacked: true, normalized: true, x: "country" }, { type: "combo", y2: "profit" }]) {
  test(`server/client SVG parity: ${JSON.stringify(variant)}`, () => {
    const html = render({ ...variant, controls: true });
    const payload = controls(html);
    const before = JSON.stringify(payload.datasets);
    assert.equal(payload.draw(payload.config, payload.datasets), payload.svg);
    for (const aggregate of ["sum", "avg", "count", "min", "max"] as const) {
      const next = controls(render({ ...variant, controls: true, aggregate }));
      assert.equal(payload.draw(next.config, next.datasets), next.svg);
    }
    assert.equal(JSON.stringify(payload.datasets), before);
  });
}

test("control type choices honor shape restrictions, and new interactive variants keep legend-only behavior", () => {
  for (const [variant, expected] of [
    [{ type: "area" }, ["line", "bar", "area"]], [{ type: "bar", stacked: true }, ["bar", "area"]],
    [{ type: "bar", orientation: "horizontal", x: "country" }, ["bar"]], [{ type: "combo", y2: "profit" }, ["combo"]],
  ] as const) {
    const html = render({ ...variant, controls: true });
    const picker = html.match(/data-dk-control="type"[^>]*>([\s\S]*?)<\/select>/u)?.[1] ?? "";
    assert.deepEqual([...picker.matchAll(/<option value="([^"]+)"/gu)].map((match) => match[1]), expected);
    const interactive = render({ ...variant, interactive: true });
    assert.match(interactive, /data-dk-toggle-series=/u);
    assert.doesNotMatch(interactive, /<select/u);
  }
  assert.match(render({ type: "combo", y2: "profit", controls: true }), /data-dk-control="y2"/u);
});

test("new variants preserve escaping, the 2 MiB cap, and default light/dark brand palettes", () => {
  const hostile = '</script><img onerror="evil()">&\u2028\u2029';
  const html = render({ title: hostile, controls: true }, rows.map((row) => ({ ...row, country: hostile, note: hostile })));
  assert.doesNotMatch(controls(html).svg, /<img|<script/u);
  assert.equal(controls(html).draw(controls(html).config, controls(html).datasets), controls(html).svg);
  assert.match(html, /&lt;\/script&gt;/u);
  assert.throws(() => render({ controls: true }, rows.map((row) => ({ ...row, note: "<".repeat(360000) }))), /dataset too large for interactive controls/u);
  for (const [mode, bg] of [["dark", "#09090B"], ["light", "#F7F7F9"]] as const) {
    const preview = render({}, rows, mode);
    assert.ok(preview.includes(`--brand-color-background:${bg};`));
    assert.match(preview, /--dk-series-0:#8B5CF6;/u);
  }
});

// Scrollbar fix refreshes six complete-document hashes for the shared CSS addition only.
test("line/bar static, interactive, and controls hashes match with absent/false modifiers and themed scrollbars", () => {
  const baselineRows = [{ month: "2026-01-01", country: "NA", revenue: 10 }, { month: "2026-02-01", country: "NA", revenue: 15 }, { month: "2026-01-01", country: "EMEA", revenue: 8 }];
  const hashes = { "line-static": "52f3236c5273cae51d14d79707d2f878d2b4cac3d6623d0cbd245edbd1cf03d2", "line-interactive": "34d79a61db5b46edc2077d5d4dae4252f957a0a39b52ae60c899b216fdd7b950", "line-controls": "d620281e85d6861114174cad82ae693ef98ab2d63813496d6cc1373eed2e7cf4", "bar-static": "2e16efe8c2f9094fbb6ef9c8d2782f5ebc32a7b351bae14eeba0c2b93d30a987", "bar-interactive": "0de06393eab1cfa8131b0a6c4294c6a5870d52164dbf3c3f8e038e2936dd7192", "bar-controls": "48fcc130bc67f94e623926f773967be47fa444738b56d41ffe33479b6555b62d" };
  for (const type of ["line", "bar"] as const) for (const behavior of ["static", "interactive", "controls"] as const) for (const extra of [{}, { stacked: false, normalized: false }]) {
    const html = renderShell([{ component: "ChartCard", props: { type, dataRef: "sales", x: "month", y: "revenue", seriesBy: "country", ...(behavior === "static" ? {} : { [behavior]: true }), ...extra } }], { id: "baseline" }, { sales: baselineRows });
    assert.equal(createHash("sha256").update(html).digest("hex"), hashes[`${type}-${behavior}`]);
  }
});
