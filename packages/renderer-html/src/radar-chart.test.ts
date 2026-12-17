import assert from "node:assert/strict";
import { test } from "node:test";
import { RadarChartSpec, radarChartContract, DashboardGridSpec, contracts, validateSpec } from "@m4tic/core";

const base = { axes: ["Revenue", "Profit", "Growth"], series: [{ name: "2026", values: [80, 60, 90] }] };
const parse = (props: Record<string, unknown>) => RadarChartSpec.safeParse({ component: "RadarChart", props: { ...base, ...props } });

test("radar schemas accept 3–8 axes and 1–6 series with existing-style defaults", () => {
  for (let count = 3; count <= 8; count++) for (let series = 1; series <= 6; series++) {
    const result = parse({ axes: Array.from({ length: count }, (_, i) => `Axis ${i}`),
      series: Array.from({ length: series }, (_, i) => ({ name: `Series ${i}`, values: Array(count).fill(i) })),
    });
    assert.ok(result.success);
    assert.equal(result.data.props.format, "number");
    assert.equal(result.data.props.showLegend, true);
    assert.equal(result.data.props.showAxisValues, true);
    assert.equal(result.data.props.size, undefined);
    assert.equal(result.data.props.min, undefined);
    assert.equal(result.data.props.max, undefined);
  }
});

test("radar schemas reject out-of-bounds counts, blank names/axes, and nonfinite values", () => {
  for (const props of [{ axes: ["A", "B"] }, { axes: Array(9).fill("A") }, { axes: ["A", "", "C"] },
    { series: [] }, { series: Array(7).fill(base.series[0]) }, { series: [{ name: "", values: [1, 2, 3] }] },
    { series: [{ name: "A", values: [1, 2] }] }, { series: [{ name: "A", values: Array(9).fill(1) }] },
    ...[NaN, Infinity, -Infinity].map((value) => ({ series: [{ name: "A", values: [1, value, 3] }] })),
  ]) assert.equal(parse(props).success, false);
});

test("radar reports one concise length mismatch per series with its index", () => {
  const result = parse({ axes: ["A", "B", "C", "D", "E"], series: [
    { name: "One", values: [1, 2, 3] }, { name: "Two", values: [1, 2, 3, 4] },
  ] });
  assert.equal(result.success, false);
  if (result.success) throw new Error("Expected mismatch errors");
  assert.deepEqual(result.error.issues.map((issue) => issue.path), [["props", "series", 0, "values"], ["props", "series", 1, "values"]]);
  assert.deepEqual(result.error.issues.map((issue) => issue.message), [
    "RadarChart series[0] values must match 5 axes", "RadarChart series[1] values must match 5 axes",
  ]);
});

test("radar max can equal the observed maximum but cannot be smaller or nonpositive", () => {
  assert.ok(parse({ max: 90 }).success); assert.ok(parse({ max: 100 }).success);
  for (const max of [0, -10, 89, Infinity]) assert.equal(parse({ max }).success, false);
  const tooSmall = parse({ max: 89 });
  if (tooSmall.success) throw new Error("Expected max error");
  assert.match(tooSmall.error.issues[0].message, /max must be >= every value/u);
  assert.ok(parse({ series: [{ name: "Zero", values: [0, 0, 0] }] }).success);
});

test("radar rejects negatives and nonzero minima while accepting explicit min 0", () => {
  assert.ok(parse({ min: 0 }).success);
  for (const min of [-1, 1, 0.01]) {
    const result = parse({ min }); assert.equal(result.success, false);
    if (!result.success) assert.match(result.error.issues[0].message, /min must be 0/u);
  }
  const negative = parse({ series: [{ name: "Negative", values: [1, -1, 3] }] });
  assert.equal(negative.success, false);
  if (!negative.success) assert.match(negative.error.issues[0].message, /values must be >= 0/u);
});

test("radar format, flags, optional title, and 120–640 size bounds are enforced", () => {
  for (const format of ["number", "currency", "percent"]) for (const size of [undefined, 120, 120.5, 400, 640]) {
    assert.ok(parse({ format, size, showLegend: false, showAxisValues: false, title: "Performance" }).success);
  }
  for (const props of [{ format: "date" }, { showLegend: "true" }, { showAxisValues: 1 }, { title: 1 }, { size: 119 }, { size: 641 }]) {
    assert.equal(parse(props).success, false);
  }
});

test("radar contract, example, exports, and nested grid validation are registered additively", () => {
  assert.equal(contracts.at(-1), radarChartContract);
  assert.equal(radarChartContract.name, "RadarChart");
  assert.ok(RadarChartSpec.safeParse(radarChartContract.example).success);
  const grid = { component: "DashboardGrid", props: { children: [{ span: 8, spec: radarChartContract.example }] } };
  assert.ok(DashboardGridSpec.safeParse(grid).success);
  assert.equal(validateSpec([grid], { id: "test" }).ok, true);
  const invalid = { component: "DashboardGrid", props: { children: [{ spec: { component: "RadarChart", props: { ...base, max: 1 } } }] } };
  assert.ok(validateSpec([invalid], { id: "test" }).errors.some((error) => error.includes("DashboardGrid > child[0] (RadarChart) spec invalid")));
});
