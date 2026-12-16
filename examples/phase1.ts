import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { z } from "zod";
import { ChartCardSpec, DashboardGridSpec } from "../packages/core/src/index.js";
import { inspectDataset, resolveDataset } from "../packages/mcp-server/src/datasets.js";
import { loadBrandById } from "../packages/mcp-server/src/resources.js";
import { renderShell } from "../packages/renderer-html/src/index.js";

type Grid = z.input<typeof DashboardGridSpec>;
type Child = Grid["props"]["children"][number];

/** All Phase 1 previews exercise the real default-brand fallback, not a synthetic theme. */
export function writePhase1Fixtures(repoRoot: string): string[] {
  const summary = inspectDataset(join(repoRoot, "examples", "fixtures", "phase1-country-metrics.csv"));
  const rows = resolveDataset(summary.dataRef);
  const fixtures = { [summary.dataRef]: rows };
  const common = { dataRef: summary.dataRef, x: "date", y: "revenue", seriesBy: "country", format: "currency" as const, showLabels: false };
  const charts: { name: string; props: z.input<typeof ChartCardSpec>["props"] }[] = [
    { name: "area", props: { ...common, type: "area", title: "Revenue over time", interactive: true } },
    { name: "stacked-area", props: { ...common, type: "area", stacked: true, title: "Cumulative revenue" } },
    { name: "stacked-bar", props: { ...common, type: "bar", stacked: true, title: "Revenue by market" } },
    { name: "normalized-bar", props: { ...common, type: "bar", stacked: true, normalized: true, title: "Revenue mix" } },
    { name: "horizontal-bar", props: { ...common, type: "bar", x: "country", seriesBy: undefined, orientation: "horizontal" as const, title: "Market revenue" } },
    { name: "combo", props: { ...common, type: "combo", y2: "profit", title: "Revenue and total profit" } },
    { name: "scatter", props: { ...common, type: "scatter", x: "spend", title: "Spend versus revenue" } },
    { name: "bubble", props: { ...common, type: "bubble", x: "spend", sizeKey: "customers", title: "Market efficiency and customer count" } },
  ];
  const metrics: Child[] = (["accent", "success", "danger"] as const).map((sparklineTone, index) => ({
    span: 4, spec: { component: "MetricCard", props: {
      label: ["Canada revenue", "Germany revenue", "Japan revenue"][index],
      value: Number(rows.filter((row) => row.country === ["Canada", "Germany", "Japan"][index]).at(-1)!.revenue),
      format: "currency", sparklineTone,
      sparkline: rows.filter((row) => row.country === ["Canada", "Germany", "Japan"][index]).map((row) => Number(row.revenue)),
    } },
  }));
  const paths: string[] = [];
  function write(name: string, mode: "light" | "dark", children: Child[]) {
    const brand = loadBrandById("default", mode);
    const html = renderShell([{ component: "DashboardGrid", props: { children } }], brand, fixtures);
    if (!html.includes(`--brand-color-background:${mode === "dark" ? "#09090B" : "#F7F7F9"};`)) throw new Error("Phase 1 fixture did not load the default palette.");
    const path = join(repoRoot, "examples", "out", `phase1-${name}-${mode}.html`);
    writeFileSync(path, html, "utf-8"); paths.push(path);
  }
  for (const mode of ["light", "dark"] as const) {
    for (const chart of charts) write(chart.name, mode, [{ span: 12, spec: { component: "ChartCard", props: chart.props } }]);
    write("metric-sparkline", mode, metrics);
  }
  write("kitchen-sink", "dark", [...metrics,
    { span: 6, spec: { component: "ChartCard", props: charts[1].props } },
    { span: 6, spec: { component: "ChartCard", props: charts[5].props } },
  ]);
  write("controls-area", "dark", [{ span: 12, spec: { component: "ChartCard", props: {
    ...common, type: "area", controls: true, title: "Explore revenue, profit, and customers",
  } } }]);
  return paths;
}
