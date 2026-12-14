import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve, sep } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { ChartCardSpec, validateSpec } from "@m4tic/core";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { renderChartCard } from "./chart-card.js";
import { isSeriesReference, resolveChartSeries } from "./chart-series.js";
import { renderShell } from "./shell.js";
import { stylesheet } from "./styles.js";

function props(overrides: Record<string, unknown> = {}) {
  const { props } = ChartCardSpec.parse({ component: "ChartCard", props: {
    type: "line", dataRef: "sales", x: "date", y: "revenue", seriesBy: "country", ...overrides,
  } });
  assert.ok(isSeriesReference(props));
  return props;
}

const rows = [
  { date: "2026-03-01", country: "Japan", revenue: 30 },
  { date: "2026-02-01", country: "Germany", revenue: 20 },
  { date: "2026-01-01", country: "Japan", revenue: 10 },
  { date: "2026-01-01", country: "Germany", revenue: 12 },
  { date: "2026-01-01", country: "Germany", revenue: 8 },
  { date: "2026-03-01", country: "Germany", revenue: 40 },
];

test("the third chart alternative exposes x/y/seriesBy/aggregate without accepting incomplete bindings", () => {
  assert.equal(props().aggregate, "sum");
  assert.equal(props().format, "number");
  for (const overrides of [{ y: undefined }, { x: undefined }, { x: "" }, { aggregate: "median" }, { labelKey: "country" }]) {
    assert.throws(() => props(overrides));
  }
  const schema = z.toJSONSchema(ChartCardSpec, { io: "input", target: "draft-7" });
  const branches = (schema.properties?.props as { anyOf: { required: string[]; properties: Record<string, unknown> }[] }).anyOf;
  const series = branches.find((branch) => branch.required.includes("x"));
  assert.ok(series);
  assert.ok(series.required.includes("dataRef") && series.required.includes("y"));
  assert.ok("seriesBy" in series.properties && "aggregate" in series.properties);
});

test("grouping produces deterministic country series, chronological points, and leaves rows unchanged", () => {
  const original = structuredClone(rows);
  const series = resolveChartSeries(rows, props());
  assert.deepEqual(series.map((group) => group.name), ["Germany", "Japan"]);
  assert.deepEqual(series[0].points, [
    { x: "2026-01-01T00:00:00.000Z", y: 20 },
    { x: "2026-02-01T00:00:00.000Z", y: 20 },
    { x: "2026-03-01T00:00:00.000Z", y: 40 },
  ]);
  assert.deepEqual(resolveChartSeries([...rows].reverse(), props()), series);
  assert.deepEqual(rows, original);
});

test("sum and average produce different Y values for duplicate X values", () => {
  assert.equal(resolveChartSeries(rows, props({ aggregate: "sum" }))[0].points[0].y, 20);
  assert.equal(resolveChartSeries(rows, props({ aggregate: "avg" }))[0].points[0].y, 10);
});

test("distinct primitive series keys are not merged by their display names", () => {
  const series = resolveChartSeries([
    { date: 1, country: 1, revenue: 2 }, { date: 1, country: "1", revenue: 3 },
  ], props());
  assert.equal(series.length, 2);
  assert.deepEqual(series.map((group) => group.points[0].y), [2, 3]);
});

test("count, min, and max operate independently within each series/X bucket", () => {
  for (const [aggregate, expected] of [["count", 2], ["min", 8], ["max", 12]] as const) {
    assert.equal(resolveChartSeries(rows, props({ aggregate }))[0].points[0].y, expected);
  }
  const counted = resolveChartSeries([{ date: 1, revenue: "observation" }, { date: 1, revenue: null }],
    props({ seriesBy: undefined, aggregate: "count" }));
  assert.equal(counted[0].points[0].y, 2);
});

test("omitting seriesBy forms a single series and numeric X values sort numerically", () => {
  const series = resolveChartSeries([
    { date: "10", revenue: 4 }, { date: 2, revenue: 2 }, { date: "1", revenue: 1 }, { date: "2", revenue: 3 },
  ], props({ seriesBy: undefined }));
  assert.deepEqual(series, [{ name: "revenue", points: [{ x: 1, y: 1 }, { x: 2, y: 5 }, { x: 10, y: 4 }] }]);
});

test("equivalent timestamp instants aggregate together", () => {
  const series = resolveChartSeries([
    { date: "2026-01-01T01:00:00+01:00", revenue: 4 },
    { date: new Date("2026-01-01T00:00:00Z"), revenue: 6 },
  ], props({ seriesBy: undefined }));
  assert.deepEqual(series[0].points, [{ x: "2026-01-01T00:00:00.000Z", y: 10 }]);
});

test("the 50-point limit applies after aggregation and independently to each series", () => {
  const many = Array.from({ length: 51 }, (_, date) => ({ date, country: "Germany", revenue: 1 }));
  assert.throws(() => resolveChartSeries(many, props()), /series "Germany" exceeds the 50-point limit/u);
  assert.equal(resolveChartSeries(many.map((row) => ({ ...row, date: 1 })), props())[0].points[0].y, 51);
  const allowed = many.slice(0, 50).flatMap((row) => [row, { ...row, country: "Japan" }]);
  assert.deepEqual(resolveChartSeries(allowed, props()).map((group) => group.points.length), [50, 50]);
});

test("invalid or mixed axes, missing fields, nonnumeric values, and overflowing sums fail clearly", () => {
  assert.throws(() => resolveChartSeries([], props()), /dataset is empty/u);
  for (const date of ["country", null, "2026-02-30", Infinity]) {
    assert.throws(() => resolveChartSeries([{ date, country: "Germany", revenue: 1 }], props()), /valid ISO date/u);
  }
  assert.throws(() => resolveChartSeries([rows[0], { date: 1, country: "Japan", revenue: 1 }], props()), /mixes numbers and dates/u);
  assert.throws(() => resolveChartSeries([{ date: 1, revenue: 1 }], props()), /invalid series field/u);
  assert.throws(() => resolveChartSeries([{ date: 1, country: "Japan" }], props()), /missing Y field/u);
  for (const revenue of [null, "", "bad", Infinity]) {
    assert.throws(() => resolveChartSeries([{ date: 1, country: "Japan", revenue }], props()), /finite number/u);
  }
  assert.throws(() => resolveChartSeries([{ date: 1, revenue: Number.MAX_VALUE }, { date: 1, revenue: Number.MAX_VALUE }], props({ seriesBy: undefined })), /not a finite number/u);
});

test("multi-line SVG has one path per series, one label per shared X, and a legend", () => {
  const settings = props();
  const html = renderChartCard(settings, resolveChartSeries(rows, settings));
  assert.equal((html.match(/<path\b/gu) ?? []).length, 2);
  assert.equal((html.match(/<li class="dk-chart-legend-item"/gu) ?? []).length, 2);
  const labels = [...html.matchAll(/<text class="dk-chart-label dk-chart-x-label[^"]*"[^>]*><title>(.*?)<\/title>/gu)].map((match) => match[1]);
  assert.deepEqual(labels, ["2026-01-01", "2026-02-01", "2026-03-01"]);
  for (const path of html.matchAll(/<path\b[^>]*\bd="([^"]+)"/gu)) assert.match(path[1], /^M .+(?: L .+)+$/u);
  assert.doesNotMatch(html, /NaN|undefined|Infinity|<script/u);
  assert.match(html, /dk-chart-series-0/u);
  assert.match(html, /dk-chart-series-1/u);
});

test("grouped bars reserve a stable slot per series without inventing missing values", () => {
  const settings = props({ type: "bar" });
  const html = renderChartCard(settings, resolveChartSeries(rows, settings));
  assert.equal((html.match(/<rect\b/gu) ?? []).length, 5);
  const positions = [...html.matchAll(/<rect\b[^>]*\bx="([^"]+)"/gu)].map((match) => Number.parseFloat(match[1]));
  assert.equal(new Set(positions).size, 5);
  assert.match(html, /Germany — 2026-01-01: 20/u);
  assert.match(html, /Japan — 2026-01-01: 10/u);
  assert.doesNotMatch(html, /Japan — 2026-02-01/u);
});

test("single-series reference bars reuse the exact existing single-series renderer", () => {
  for (const seriesBy of [undefined, "country"]) {
    const settings = props({ type: "bar", seriesBy });
    const input = [{ date: 2, country: "Japan", revenue: 4 }, { date: 1, country: "Japan", revenue: 2 }];
    const html = renderChartCard(settings, resolveChartSeries(input, settings));
    const legacy = ChartCardSpec.parse({ component: "ChartCard", props: {
      type: "bar", sort: "none", data: [{ label: "1", value: 2 }, { label: "2", value: 4 }],
    } });
    assert.equal(html, renderChartCard(legacy.props));
  }
});

test("all series contribute to Y scaling, including negative values", () => {
  const settings = props({ format: "currency" });
  const series = resolveChartSeries([{ date: 1, country: "A", revenue: -100 }, { date: 1, country: "B", revenue: 1000 }], settings);
  const html = renderChartCard(settings, series);
  assert.match(html, /\$1\.2K/u);
  assert.match(html, /-\$100/u);
  const positions = [...html.matchAll(/<circle\b[^>]*\bcy="([^"]+)"/gu)].map((match) => Number.parseFloat(match[1]));
  assert.ok(positions[0] > positions[1]);
  assert.ok(positions.every((position) => position >= 0 && position <= 100));
});

test("numeric line axes reflect unequal X intervals", () => {
  const settings = props({ seriesBy: undefined });
  const html = renderChartCard(settings, resolveChartSeries([{ date: 1, revenue: 2 }, { date: 2, revenue: 3 }, { date: 10, revenue: 4 }], settings));
  const path = html.match(/<path\b[^>]*\bd="([^"]+)"/u)?.[1];
  assert.ok(path);
  const coordinates = [...path.matchAll(/[ML] ([\d.]+) ([\d.]+)/gu)].map((match) => Number(match[1]));
  assert.ok(Math.abs((coordinates[1] - coordinates[0]) / (coordinates[2] - coordinates[1]) - 1 / 8) < 0.00001);
});

test("series names and titles remain escaped, and legends wrap using brand colors", () => {
  const settings = props({ title: '<script>"&</script>' });
  const html = renderChartCard(settings, resolveChartSeries([{ date: 1, country: '<img src=x onerror="evil()">', revenue: 3 }], settings));
  assert.match(html, /&lt;img src=x onerror=&quot;evil\(\)&quot;&gt;/u);
  assert.doesNotMatch(html, /<script|<img/u);
  assert.match(stylesheet, /\.dk-chart-legend\s*\{[^}]*flex-wrap: wrap;/u);
  assert.match(stylesheet, /\.dk-chart-legend-label\s*\{[^}]*overflow-wrap: anywhere;/u);
  for (let index = 0; index < 8; index++) assert.match(stylesheet, new RegExp(`\\.dk-chart-series-${index} \\{ --dk-chart-series-color: (?:var|color-mix)\\(`, "u"));
});

for (const [type, expected] of [
  ["bar", "a26a86dc3b146901444b73455a7c1478ad4c72ebb2e73a0679086cbafc2fbbb1"],
  ["line", "5e2a18ef3155f0fddb279112abcfb5235872efb8311252eb3b0fdc1321ffbfbd"],
] as const) {
  test(`legacy ${type} inline/reference output matches the captured pre-Phase-2 HTML hash`, () => {
    const data = [{ label: "EMEA", value: 742000 }, { label: "NA", value: 875000 }];
    const common = { type, title: "Legacy Revenue", format: "currency" };
    const inline = ChartCardSpec.parse({ component: "ChartCard", props: { ...common, data } });
    const reference = ChartCardSpec.parse({ component: "ChartCard", props: { ...common, dataRef: "sales", labelKey: "region", valueKey: "revenue" } });
    const html = renderChartCard(inline.props);
    assert.equal(createHash("sha256").update(html).digest("hex"), expected);
    assert.equal(renderChartCard(reference.props, data.map(({ label, value }) => ({ region: label, revenue: value }))), html);
  });
}

test("nested shell specs aggregate referenced rows before rendering", () => {
  const settings = props();
  const specs = [{ component: "DashboardGrid", props: { children: [{ span: 12, spec: { component: "ChartCard", props: settings } }] } }];
  assert.equal(validateSpec(specs, { id: "test" }).ok, true);
  const html = renderShell(specs, { id: "test" }, { sales: rows });
  assert.equal((html.match(/<path\b/gu) ?? []).length, 2);
  assert.match(html, /Germany — 2026-01-01: 20/u);
});

test("compiled MCP renders CSV multi-series previews and reports per-series budget failures", async (t) => {
  const directory = mkdtempSync(join(tmpdir(), "m4tic-series-"));
  const path = join(directory, "sales.csv");
  writeFileSync(path, "date,country,revenue\n" + rows.map((row) => `${row.date},${row.country},${row.revenue}`).join("\n"));
  const transport = new StdioClientTransport({ command: process.execPath,
    args: [fileURLToPath(new URL("../../mcp-server/dist/index.js", import.meta.url))], cwd: directory, stderr: "pipe" });
  transport.stderr?.on("data", () => {});
  const client = new Client({ name: "series-chart-test", version: "1.0.0" });
  t.after(async () => {
    try { await client.close(); }
    finally {
      assert.ok(resolve(directory).startsWith(resolve(tmpdir()) + sep));
      assert.ok(basename(directory).startsWith("m4tic-series-"));
      rmSync(directory, { recursive: true, force: true });
    }
  });
  await client.connect(transport);
  const inspected = CallToolResultSchema.parse(await client.callTool({ name: "inspect_dataset", arguments: { path } }));
  assert.ok(inspected.content[0].type === "text");
  const { dataRef } = JSON.parse(inspected.content[0].text);
  const specs = [{ component: "ChartCard", props: props({ dataRef }) }];
  const result = CallToolResultSchema.parse(await client.callTool({ name: "render_preview", arguments: { specs, brandId: "__series_default__" } }));
  assert.ok(!result.isError && result.content[0].type === "text");
  const preview = join(directory, "output", "dashboard-preview.html");
  assert.equal(result.content[0].text, `Success: Dashboard rendered and saved to ${preview}`);
  const html = readFileSync(preview, "utf-8");
  assert.equal((html.match(/<path\b/gu) ?? []).length, 2);
  assert.equal((html.match(/<script>/gu) ?? []).length, 1, "only the existing shell sorting script is present");
  writeFileSync(path, "date,country,revenue\n" + Array.from({ length: 51 }, (_, date) => `${date},Germany,1`).join("\n"));
  const error = CallToolResultSchema.parse(await client.callTool({ name: "render_preview", arguments: { specs, brandId: "__series_default__" } }));
  assert.ok(error.isError && error.content[0].type === "text");
  assert.match(error.content[0].text, /50-point limit/u);
  assert.doesNotMatch(error.content[0].text, /<html|\n\s+at /u);
});
