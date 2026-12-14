import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { ChartCardSpec, contracts, validateSpec } from "@m4tic/core";
import { renderChartCard } from "./chart-card.js";
import { resolveDataRef } from "./data-ref.js";
import { renderShell } from "./shell.js";

const chart = (props = {}) => ChartCardSpec.parse({ component: "ChartCard", props: { type: "bar", dataRef: "sales", ...props } });

test("chart schemas require exactly one source and default reference mappings", () => {
  const props = chart().props;
  assert.ok(props.dataRef !== undefined);
  assert.equal(props.labelKey, "label");
  assert.equal(props.valueKey, "value");
  assert.equal(chart({ dataRef: "./data/sales.xlsx" }).props.dataRef, "./data/sales.xlsx");
  for (const props of [{ type: "bar" }, { type: "bar", dataRef: "" }, {
    type: "bar", dataRef: "sales", data: [{ label: "NA", value: 1 }],
  }]) assert.equal(ChartCardSpec.safeParse({ component: "ChartCard", props }).success, false);
  const schema = z.toJSONSchema(ChartCardSpec, { io: "input", target: "draft-7" });
  const alternatives = (schema.properties?.props as { anyOf: { required: string[]; properties: Record<string, unknown> }[] }).anyOf;
  assert.equal(alternatives.length, 3);
  assert.ok(alternatives.some((branch) => branch.required.includes("data")));
  assert.ok(alternatives.some((branch) => branch.required.includes("dataRef") && "labelKey" in branch.properties));
});

test("legacy inline charts and every component contract example remain valid", () => {
  for (const contract of contracts) assert.ok(contract.spec.safeParse(contract.example).success, contract.name);
  const spec = ChartCardSpec.parse({ component: "ChartCard", props: {
    type: "line", sort: "none", data: [{ label: "Q1", value: 1 }, { label: "Q2", value: 2 }],
  } });
  assert.match(renderChartCard(spec.props), /dk-chart-line/u);
  assert.equal(validateSpec([spec], { id: "test" }).ok, true);
});

test("resolved charts map fields, sort a copy, and escape dataset labels", () => {
  const rows = [{ region: '<img src=x onerror="evil()">', revenue: "10" }, { region: "EMEA", revenue: 20 }];
  const original = structuredClone(rows);
  const html = renderChartCard(chart({ labelKey: "region", valueKey: "revenue" }).props, rows);
  assert.equal((html.match(/<rect\b/gu) ?? []).length, 2);
  assert.match(html, /&lt;img src=x onerror=&quot;evil\(\)&quot;&gt;/u);
  assert.doesNotMatch(html, /<img/u);
  assert.deepEqual(rows, original);
});

test("referenced charts enforce point limits and reject missing or non-numeric fields", () => {
  const props = chart().props;
  assert.throws(() => renderChartCard(props), /dataset not resolved/u);
  for (const rows of [[], Array.from({ length: 51 }, () => ({ label: "NA", value: 1 }))]) {
    assert.throws(() => renderChartCard(props, rows), /1–50 points/u);
  }
  assert.throws(() => renderChartCard(props, [{ value: 1 }]), /invalid label field/u);
  for (const value of [null, "", "bad", true, Infinity]) {
    assert.throws(() => renderChartCard(props, [{ label: "NA", value }]), /must be a finite number/u);
  }
});

test("flat and nested tables/charts consume the same preloaded dataset", () => {
  const rows = [{ region: "UK & Ireland", revenue: 742000 }, { region: "NA", revenue: 875000 }];
  const fixtures = { "./data/sales.csv": rows };
  const specs = [
    { component: "ChartCard", props: { type: "bar", dataRef: "./data/sales.csv", labelKey: "region", valueKey: "revenue" } },
    { component: "DataTable", props: { dataRef: "./data/sales.csv", columns: [
      { key: "region", label: "Region", type: "string" }, { key: "revenue", label: "Revenue", type: "currency" },
    ] } },
  ];
  const nested = { component: "DashboardGrid", props: { children: specs.map((spec) => ({ span: 6, spec })) } };
  for (const input of [specs, [nested]]) {
    const html = renderShell(input, { id: "test" }, fixtures);
    assert.match(html, /dk-chart-bar/u);
    assert.match(html, /UK &amp; Ireland/u);
    assert.match(html, /\$875,000\.00/u);
    assert.doesNotMatch(html, /spec invalid/u);
  }
  assert.deepEqual(resolveDataRef("./data/sales.csv", fixtures), rows);
  assert.deepEqual(resolveDataRef("missing", fixtures), []);
});
