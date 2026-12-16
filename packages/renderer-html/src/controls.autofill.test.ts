import assert from "node:assert/strict";
import { test } from "node:test";
import { ChartCardSpec, DataTableSpec } from "@m4tic/core";
import { renderShell } from "./shell.js";
import { renderChartCard } from "./chart-card.js";
import { renderDataTable } from "./data-table.js";
import { isSeriesReference, resolveChartSeries } from "./chart-series.js";

const rows = [{ date: "2026-01-01", country: "A", revenue: 10 }, { date: "2026-02-01", country: "B", revenue: 20 }];
const chart = { component: "ChartCard", props: { type: "line", dataRef: "sales", x: "date", y: "revenue", seriesBy: "country", controls: true } };
const table = { component: "DataTable", props: { dataRef: "sales", filterable: true,
  columns: [{ key: "country", label: "Country", type: "string" }] } };

function fields(html: string) {
  return [...html.matchAll(/<(?:select|input)\b([^>]*)>/gu)].map((match) =>
    Object.fromEntries([...match[1].matchAll(/([\w-]+)="([^"]*)"/gu)].map((attr) => [attr[1], attr[2]])));
}
function check(html: string, count: number) {
  const inputs = fields(html);
  assert.equal(inputs.length, count);
  for (const input of inputs) {
    assert.match(input.id, /^dk-(?:controls|chart|table)-\d+-[\w]+$/u);
    assert.equal(input.name, input.id);
    assert.equal(input.autocomplete, "off");
  }
  assert.equal(new Set(inputs.map((input) => input.id)).size, count);
}

test("nested and flat chart controls, type toggles, and table filters have unique stable autofill attributes", () => {
  const interactive = { ...chart, props: { ...chart.props, controls: false, interactive: true } };
  const specs = [{ component: "DashboardGrid", props: { children: [
    { span: 6, spec: { ...chart, props: { ...chart.props, dataRef: ["sales", "forecast"] } } },
    { span: 6, spec: chart }, { span: 6, spec: interactive }, { span: 6, spec: table },
  ] } }, interactive, table];
  const fixtures = { sales: rows, forecast: rows };
  const html = renderShell(specs, { id: "test" }, fixtures);
  check(html, 15);
  assert.equal(html, renderShell(specs, { id: "test" }, fixtures));
  assert.match(html, /id="dk-controls-0-dataset"/u);
  assert.match(html, /id="dk-table-5-filter"/u);
});

test("standalone renderers accept instance indexes for explicitly composed documents", () => {
  const { props } = ChartCardSpec.parse({ ...chart, props: { ...chart.props, controls: false, interactive: true } });
  assert.ok(isSeriesReference(props));
  const svg = renderChartCard(props, resolveChartSeries(rows, props), undefined, 8);
  const { props: tableProps } = DataTableSpec.parse(table);
  const html = svg + renderDataTable(tableProps, rows, 9);
  check(html, 2);
  assert.match(html, /id="dk-chart-8-type"/u);
  assert.match(html, /id="dk-table-9-filter"/u);
});
