import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve, sep } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { ChartCardSpec } from "@m4tic/core";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { renderChartCard } from "./chart-card.js";
import { isSeriesReference, resolveChartSeries } from "./chart-series.js";
import { renderShell } from "./shell.js";
import { dkRenderChartSvg, type ChartControlConfig, type ControlDatasets } from "./chart-controls-svg.js";

const rows = [
  { date: "2026-02-01", country: "Japan", revenue: 30, units: 3, profit: 9 },
  { date: "2026-01-01", country: "Germany", revenue: 20, units: 2, profit: 5 },
  { date: "2026-01-01", country: "Japan", revenue: 10, units: 1, profit: 2 },
  { date: "2026-02-01", country: "Germany", revenue: 40, units: 4, profit: 10 },
  { date: "2026-01-01", country: "Canada", revenue: 12, units: 2, profit: 3 },
  { date: "2026-01-01", country: "Germany", revenue: 10, units: 1, profit: 4 },
];
const base = { title: "Country Revenue", type: "line", dataRef: "sales", x: "date", y: "revenue", seriesBy: "country", format: "currency" };
const decode = (value: string) => value.replace(/&(amp|lt|gt|quot);/gu, (_, entity: string) =>
  ({ amp: "&", lt: "<", gt: ">", quot: '"' } as Record<string, string>)[entity]);
const hash = (html: string) => createHash("sha256").update(html).digest("hex");
function render(overrides: Record<string, unknown> = {}, fixtures: Record<string, unknown[]> = { sales: rows }) {
  return renderShell([{ component: "ChartCard", props: { ...base, controls: true, ...overrides } }], { id: "test" }, fixtures);
}
function parts(html: string) {
  const json = html.match(/<script type="application\/json" id="dk-datasets">([\s\S]*?)<\/script>/u)?.[1];
  const svg = html.match(/data-dk-chart-canvas>([\s\S]*?)<\/div>/u)?.[1];
  const config = html.match(/data-dk-config="([^"]*)"/u)?.[1];
  const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gu)].map((match) => match[1]).find((code) => code.includes("function dkRenderChartSvg"));
  assert.ok(json && svg && config && script);
  return { json, svg, config: JSON.parse(decode(config)) as ChartControlConfig,
    datasets: JSON.parse(json).datasets as ControlDatasets, script };
}
function client(script: string) {
  const context: Record<string, unknown> = {};
  runInNewContext(script, context);
  assert.equal(typeof context.dkRenderChartSvg, "function");
  Object.defineProperty(context, "document", { get() { throw new Error("Pure renderer accessed the DOM"); } });
  return context.dkRenderChartSvg as (config: ChartControlConfig, datasets: ControlDatasets) => string;
}

test("series controls accept string/array refs and reject multiple refs without controls", () => {
  for (const dataRef of ["sales", ["sales"], ["sales", "other"]]) {
    assert.equal(ChartCardSpec.safeParse({ component: "ChartCard", props: { ...base, dataRef, controls: true } }).success, true);
  }
  for (const controls of [undefined, false]) {
    const result = ChartCardSpec.safeParse({ component: "ChartCard", props: { ...base, dataRef: ["sales", "other"], controls } });
    assert.equal(result.success, false);
    if (!result.success) assert.ok(result.error.issues.some((issue) => issue.message === "multiple dataRefs require controls: true"));
    assert.equal(ChartCardSpec.safeParse({ component: "ChartCard", props: { ...base, dataRef: ["sales"], controls } }).success, true);
  }
  // Unknown controls on the unchanged legacy alternatives must not embed any dataset.
  for (const source of [{ data: [{ label: "A", value: 1 }] }, { dataRef: "sales", labelKey: "country", valueKey: "revenue" }]) {
    const html = renderShell([{ component: "ChartCard", props: { type: "bar", ...source, controls: true } }], { id: "test" }, { sales: rows });
    assert.doesNotMatch(html, /id="dk-datasets"|data-dk-controls-chart/u);
  }
});

test("controls emit accessible selectors, numeric-only Y choices, JSON, SVG, and a shared client script", () => {
  const html = render();
  // Phase 0 adds autofill attributes; preserve the label/selector assertions and check the additions.
  for (const name of ["type", "x", "y", "seriesBy", "aggregate"]) assert.match(html, new RegExp(`<label>[^<]+<select data-dk-control="${name}" id="dk-controls-0-${name}" name="dk-controls-0-${name}" autocomplete="off">`, "u"));
  assert.doesNotMatch(html, /data-dk-control="dataset"/u);
  const options = html.match(/data-dk-control="y"[^>]*>([\s\S]*?)<\/select>/u)?.[1] ?? "";
  assert.match(options, /value="revenue" selected/u);
  assert.match(options, /value="units"/u);
  assert.match(options, /value="profit"/u);
  assert.doesNotMatch(options, /country|date/u);
  assert.match(html, /data-dk-toggle-series=/u);
  assert.equal((html.match(/<script>/gu) ?? []).length, 2);
  assert.match(parts(html).svg, /^<svg[\s\S]*<\/svg>$/u);
});

test("dataset selector is shown only for multiple distinct references", () => {
  const html = render({ dataRef: ["sales", "other", "sales"] }, { sales: rows, other: rows });
  const picker = html.match(/data-dk-control="dataset"[^>]*>([\s\S]*?)<\/select>/u)?.[1] ?? "";
  assert.equal((picker.match(/<option /gu) ?? []).length, 2);
  assert.doesNotMatch(render({ dataRef: ["sales", "sales"] }), /data-dk-control="dataset"/u);
});

test("one document bundle deduplicates datasets shared by multiple controlled charts", () => {
  const specs = [1, 2].map(() => ({ component: "ChartCard", props: { ...base, controls: true, dataRef: ["sales", "other"] } }));
  const html = renderShell(specs, { id: "test" }, { sales: rows, other: rows });
  assert.equal((html.match(/id="dk-datasets"/gu) ?? []).length, 1);
  assert.equal((html.match(/function dkRenderChartSvg\(/gu) ?? []).length, 1);
  assert.deepEqual(Object.keys(parts(html).datasets), ["sales", "other"]);
});

test("embedded JSON escapes delimiters, quotes, and line separators without losing data", () => {
  const attack = '</script><img src=x onerror="evil()">&\u2028\u2029';
  const ref = `sales${attack}`;
  const input = rows.map((row) => ({ ...row, country: row.country === "Germany" ? attack : row.country, notes: attack, [attack]: true }));
  const html = render({ dataRef: ref }, Object.fromEntries([[ref, input]]));
  const payload = parts(html);
  assert.doesNotMatch(payload.json, /[<>&\u2028\u2029]/u);
  for (const escape of ["\\u003c", "\\u003e", "\\u0026", "\\u2028", "\\u2029"]) assert.ok(payload.json.includes(escape));
  assert.equal(payload.datasets[ref].rows[0].notes, attack);
  assert.equal((html.match(/<script\b/gu) ?? []).length, 3);
  assert.doesNotMatch(payload.script, /onerror="evil/u);
  assert.match(html, /&lt;\/script&gt;&lt;img/u);
  assert.doesNotMatch(client(payload.script)(payload.config, payload.datasets), /<script|<img/u);
});

test("control metadata uses inspection inference while boolean/null columns map to mixed", () => {
  const payload = parts(render({}, { sales: rows.map((row) => ({ ...row, active: true, empty: null })) }));
  assert.deepEqual(payload.datasets.sales.columns, [
    { name: "date", type: "date" }, { name: "country", type: "string" },
    { name: "revenue", type: "number" }, { name: "units", type: "number" }, { name: "profit", type: "number" },
    { name: "active", type: "mixed" }, { name: "empty", type: "mixed" },
  ]);
});

for (const type of ["line", "bar"] as const) for (const countries of [2, 3]) {
  test(`server/client SVG is identical for ${type}, ${countries} series, and each aggregation`, () => {
    for (const aggregate of ["sum", "avg", "count", "min", "max"] as const) {
      const input = countries === 2 ? rows.filter((row) => row.country !== "Canada") : rows;
      const payload = parts(render({ type, aggregate }, { sales: input }));
      const before = JSON.stringify(payload.datasets);
      assert.equal(client(payload.script)(payload.config, payload.datasets), payload.svg);
      assert.equal(JSON.stringify(payload.datasets), before);
      assert.equal((payload.svg.match(/data-dk-series=/gu) ?? []).length, countries);
    }
  });
}

test("categorical X, alternate Y, and no grouping use the same shared SVG builder", () => {
  const payload = parts(render({ type: "bar", x: "country", y: "profit", seriesBy: undefined, aggregate: "avg" }));
  assert.equal(client(payload.script)(payload.config, payload.datasets), payload.svg);
  assert.match(payload.svg, /Germany/u);
  assert.equal((payload.svg.match(/<rect\b/gu) ?? []).length, 3);
  const sum = parts(render({ aggregate: "sum" })).svg;
  const avg = parts(render({ aggregate: "avg" })).svg;
  assert.notEqual(sum, avg);
  assert.match(sum, /Germany — 2026-01-01: \$30\.00/u);
  assert.match(avg, /Germany — 2026-01-01: \$15\.00/u);
});

test("shared browser renderer enforces the per-series limit after aggregation", () => {
  const payload = parts(render());
  const draw = client(payload.script);
  const data: ControlDatasets = { many: { columns: [{ name: "date", type: "number" }, { name: "revenue", type: "number" }],
    rows: Array.from({ length: 51 }, (_, date) => ({ date, revenue: 1 })) } };
  assert.throws(() => draw({ ...payload.config, dataRef: "many", seriesBy: undefined }, data), /50-point limit/u);
  data.many.rows = data.many.rows.map((row) => ({ ...row, date: 1 }));
  assert.doesNotThrow(() => draw({ ...payload.config, dataRef: "many", seriesBy: undefined }, data));
});

test("zone-less timestamps are rendered as UTC independently of browser timezone", () => {
  const payload = parts(render());
  for (const row of payload.datasets.sales.rows) row.date = `${String(row.date)}T12:34:56`;
  class BrowserDate extends Date {
    static override parse(value: string): number {
      assert.ok(!/^\d{4}-\d{2}-\d{2}T[\d:.]+$/u.test(value), "renderer must disambiguate zone-less timestamps");
      return Date.parse(value);
    }
  }
  const context: Record<string, unknown> = { Date: BrowserDate };
  runInNewContext(payload.script, context);
  const draw = context.dkRenderChartSvg as (config: ChartControlConfig, data: ControlDatasets) => string;
  assert.equal(draw(payload.config, payload.datasets), dkRenderChartSvg(payload.config, payload.datasets));
  assert.match(draw(payload.config, payload.datasets), /T12:34:56\.000Z/u);
});

// Phase 0 resets 3 affected hashes to 0.6.0: both documents and the Phase 3a form markup.
// Unaffected static component hashes and every behavioral assertion are retained.
// Scrollbar fix refreshes only the two document hashes; component hashes remain unchanged.
test("controls absent/false preserve component bytes and the document baseline with themed scrollbars", () => {
  const input = rows.slice(0, 4).map(({ date, country, revenue }) => ({ date, country, revenue }));
  for (const [interactive, componentHash, shellHash] of [
    [false, "cbf208f93d0f0f8baa8e13cb0765d7ee44fafc0a76ce8d2c6d518fba70890ad3", "430b442bbaba59639fe680c2a51049944880dd3ae1a979c985227dfd644fa0b3"],
    [true, "dbe178fc1c79ae7c0fd1367d2dbca4cb294f4c13d7c12d9698c216f325926575", "6ec965327967064359a42f91dcaf4666d9dbddc38b588710bf7fdff99e84f0f4"],
  ] as const) for (const controls of [undefined, false]) {
    const spec = ChartCardSpec.parse({ component: "ChartCard", props: { ...base, interactive, ...(controls === undefined ? {} : { controls }) } });
    assert.ok(isSeriesReference(spec.props));
    assert.equal(hash(renderChartCard(spec.props, resolveChartSeries(input, spec.props))), componentHash);
    assert.equal(hash(renderShell([spec], { id: "test" }, { sales: input })), shellHash);
  }
  const spec = ChartCardSpec.parse({ component: "ChartCard", props: {
    title: "Legacy Revenue", type: "bar", format: "currency", controls: false,
    data: [{ label: "EMEA", value: 742000 }, { label: "NA", value: 875000 }],
  } });
  assert.equal(hash(renderChartCard(spec.props)), "a26a86dc3b146901444b73455a7c1478ad4c72ebb2e73a0679086cbafc2fbbb1");
  assert.equal(render({ dataRef: ["sales"], controls: false }), render({ dataRef: "sales", controls: false }));
});

test("the 2 MiB budget covers total escaped JSON and counts shared references only once", () => {
  const large = [{ date: "2026-01-01", country: "A", revenue: 1, notes: "x".repeat(1100000) }];
  assert.doesNotThrow(() => renderShell([1, 2].map(() => ({ component: "ChartCard", props: { ...base, controls: true } })), { id: "test" }, { sales: large }));
  assert.throws(() => render({ dataRef: ["sales", "other"] }, { sales: large, other: large }), /dataset too large for interactive controls \([\d.]+ MiB > 2 MiB\); reduce rows or use non-interactive charts/u);
  assert.throws(() => render({}, { sales: [{ date: "2026-01-01", country: "A", revenue: 1, notes: "<".repeat(360000) }] }), /dataset too large for interactive controls/u);
});

test("compiled MCP resolves multiple file refs, keeps data out of responses, and writes nothing on size failure", async (t) => {
  const directory = mkdtempSync(join(tmpdir(), "m4tic-controls-"));
  writeFileSync(join(directory, "sales.json"), JSON.stringify(rows));
  writeFileSync(join(directory, "other.json"), JSON.stringify(rows));
  writeFileSync(join(directory, "big.json"), JSON.stringify([{ date: "2026-01-01", country: "A", revenue: 1, notes: "<".repeat(360000) }]));
  const transport = new StdioClientTransport({ command: process.execPath,
    args: [fileURLToPath(new URL("../../mcp-server/dist/index.js", import.meta.url))], cwd: directory, stderr: "pipe" });
  transport.stderr?.on("data", () => {});
  const app = new Client({ name: "controls-integration-test", version: "1.0.0" });
  t.after(async () => {
    try { await app.close(); } finally {
      assert.ok(resolve(directory).startsWith(resolve(tmpdir()) + sep));
      assert.ok(basename(directory).startsWith("m4tic-controls-"));
      rmSync(directory, { recursive: true, force: true });
    }
  });
  await app.connect(transport);
  async function preview(dataRef: string | string[]) {
    return CallToolResultSchema.parse(await app.callTool({ name: "render_preview", arguments: {
      brandId: "__controls_default__", specs: [{ component: "ChartCard", props: { ...base, dataRef, controls: true } }],
    } }));
  }
  const oversized = await preview("./big.json");
  assert.ok(oversized.isError && oversized.content[0].type === "text");
  assert.match(oversized.content[0].text, /dataset too large for interactive controls/u);
  assert.ok(oversized.content[0].text.length < 300);
  assert.equal(existsSync(join(directory, "output")), false);
  const result = await preview(["./sales.json", "./other.json"]);
  assert.ok(!result.isError && result.content[0].type === "text");
  const output = join(directory, "output", "dashboard-preview.html");
  assert.equal(result.content[0].text, `Success: Dashboard rendered and saved to ${output}`);
  assert.doesNotMatch(result.content[0].text, /<html|datasets|revenue/u);
  const html = readFileSync(output, "utf-8");
  const payload = parts(html);
  assert.deepEqual(Object.keys(payload.datasets), ["./sales.json", "./other.json"]);
  assert.equal(client(payload.script)(payload.config, payload.datasets), payload.svg);
  assert.ok((await preview("./big.json")).isError);
  assert.equal(readFileSync(output, "utf-8"), html);
});
