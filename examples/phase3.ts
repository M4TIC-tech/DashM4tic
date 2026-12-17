import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { z } from "zod";
import { RadarChartSpec, type DashboardGridSpec } from "../packages/core/src/index.js";
import { loadBrandById } from "../packages/mcp-server/src/resources.js";
import { renderShell } from "../packages/renderer-html/src/index.js";

type Child = z.input<typeof DashboardGridSpec>["props"]["children"][number];

export function writePhase3Fixtures(repoRoot: string): string[] {
  const radar = { component: "RadarChart", props: {
    title: "Business performance", axes: ["Revenue", "Profit", "Growth", "Retention", "NPS"], max: 100,
    series: [{ name: "2026", values: [88, 75, 92, 85, 78] }, { name: "2025", values: [75, 68, 78, 82, 72] },
      { name: "Target", values: [95, 82, 95, 92, 85] }],
  } } satisfies z.input<typeof RadarChartSpec>;
  const single = { component: "RadarChart", props: {
    title: "Regional scorecard", axes: ["Revenue", "Margin", "Growth", "Retention", "NPS", "Efficiency"],
    series: [{ name: "North America", values: [88, 72, 84, 92, 78, 85] }], max: 100, showAxisValues: false,
  } } satisfies z.input<typeof RadarChartSpec>;
  const eight = { component: "RadarChart", props: {
    title: "Operating capabilities — eight axes", max: 100,
    axes: ["Revenue Performance", "Customer Acquisition Quality", "Operational Efficiency", "Regional Retention", "Customer Satisfaction", "Product Reliability", "Market Awareness", "Contribution Margin"],
    series: [{ name: "Current", values: [88, 72, 84, 92, 78, 85, 68, 75] }, { name: "Previous", values: [80, 65, 75, 85, 73, 82, 60, 68] }],
  } } satisfies z.input<typeof RadarChartSpec>;
  const zero = { component: "RadarChart", props: {
    title: "No activity yet", axes: ["Revenue", "Profit", "Growth", "Retention", "NPS"],
    series: [{ name: "New region", values: [0, 0, 0, 0, 0] }],
  } } satisfies z.input<typeof RadarChartSpec>;
  const fixtures = JSON.parse(readFileSync(join(repoRoot, "examples", "fixtures", "revenue.json"), "utf-8")) as Record<string, unknown[]>;
  const outputDir = join(repoRoot, "examples", "out");
  mkdirSync(outputDir, { recursive: true });
  const paths: string[] = [];
  function write(name: string, mode: "light" | "dark", children: Child[]) {
    const html = renderShell([{ component: "DashboardGrid", props: { children } }], loadBrandById("default", mode), fixtures);
    if (!html.includes(`--brand-color-background:${mode === "dark" ? "#09090B" : "#F7F7F9"};`) || !html.includes('class="dk-radar"')) throw new Error("Radar fixture did not use the default theme or failed to render.");
    const path = join(outputDir, `phase3-radar${name ? `-${name}` : ""}-${mode}.html`);
    writeFileSync(path, html, "utf-8"); paths.push(path);
  }
  for (const mode of ["light", "dark"] as const) {
    write("", mode, [{ span: 12, spec: radar }]);
    write("single", mode, [{ span: 12, spec: single }]);
  }
  write("8axes", "dark", [{ span: 12, spec: eight }]);
  write("edge-allzero", "dark", [{ span: 12, spec: zero }]);
  write("kitchen-sink", "dark", [
    { span: 8, spec: radar },
    { span: 4, spec: { component: "GaugeChart", props: { value: 83, max: 100, label: "Capacity", unit: "%",
      segments: [{ from: 0, to: 60, tone: "success" }, { from: 60, to: 85, tone: "warning" }, { from: 85, to: 100, tone: "danger" }],
    } } },
    { span: 4, spec: { component: "DonutChart", props: { title: "Revenue mix", data: [
      { label: "Direct", value: 62 }, { label: "Partner", value: 25 }, { label: "Marketplace", value: 13 },
    ], format: "percent" } } },
    { span: 8, spec: { component: "DataTable", props: { dataRef: "query.revenue_by_region", columns: [
      { key: "region", label: "Region", type: "string" }, { key: "revenue", label: "Revenue", type: "currency" },
    ], pageSize: 5, maxHeight: 320 } } },
  ]);
  return paths;
}
