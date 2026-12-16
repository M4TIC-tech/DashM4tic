import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { z } from "zod";
import { DashboardGridSpec, DonutChartSpec, MultiRingDonutSpec, GaugeChartSpec, RadialProgressSpec } from "../packages/core/src/index.js";
import { loadBrandById } from "../packages/mcp-server/src/resources.js";
import { renderShell } from "../packages/renderer-html/src/index.js";

type Child = z.input<typeof DashboardGridSpec>["props"]["children"][number];

export function writePhase2Fixtures(repoRoot: string): string[] {
  const data = [{ label: "Direct", value: 62 }, { label: "Partner", value: 25 }, { label: "Marketplace", value: 13 }];
  const donut = { component: "DonutChart", props: { title: "Channel mix", data, format: "percent" } } satisfies z.input<typeof DonutChartSpec>;
  const pie = { component: "DonutChart", props: { ...donut.props, title: "Channel mix — pie", variant: "pie" } } satisfies z.input<typeof DonutChartSpec>;
  const multi = { component: "MultiRingDonut", props: {
    rings: [{ label: "Current", segments: data }, { label: "Previous", segments: [{ label: "Direct", value: 51 }, { label: "Partner", value: 30 }, { label: "Marketplace", value: 19 }] }],
    format: "percent", centerLabel: "Channel mix", centerValue: "$1.2M",
  } } satisfies z.input<typeof MultiRingDonutSpec>;
  const perRing = { ...multi, props: { ...multi.props, legendMode: "perRing", rings: [...multi.props.rings,
    { label: "Forecast", segments: [{ label: "Direct", value: 65 }, { label: "Partner", value: 23 }, { label: "Marketplace", value: 12 }] },
  ] } } satisfies z.input<typeof MultiRingDonutSpec>;
  const arc = { component: "GaugeChart", props: { value: 83, max: 100, label: "Capacity", unit: "%",
    segments: [{ from: 0, to: 60, tone: "success" }, { from: 60, to: 85, tone: "warning" }, { from: 85, to: 100, tone: "danger" }],
  } } satisfies z.input<typeof GaugeChartSpec>;
  const circle = { component: "GaugeChart", props: { value: 67, max: 100, label: "Target attainment", format: "percent", variant: "circle" } } satisfies z.input<typeof GaugeChartSpec>;
  const radial = (["accent", "success", "warning", "danger"] as const).map((tone, index) => ({
    span: 3, spec: { component: "RadialProgress", props: { value: [75, 40, 92, 100][index], label: ["Plan", "Quality", "Usage", "Delivery"][index], tone } },
  } satisfies Child));
  const paths: string[] = [];
  function write(name: string, mode: "light" | "dark", children: Child[]) {
    const brand = loadBrandById("default", mode);
    const html = renderShell([{ component: "DashboardGrid", props: { children } }], brand, {});
    if (!html.includes(`--brand-color-background:${mode === "dark" ? "#09090B" : "#F7F7F9"};`)) throw new Error("Phase 2 fixture did not use the default brand palette.");
    const path = join(repoRoot, "examples", "out", `phase2-${name}-${mode}.html`);
    writeFileSync(path, html, "utf-8"); paths.push(path);
  }
  for (const mode of ["light", "dark"] as const) {
    for (const [name, spec] of [["pie", pie], ["multi-ring", multi], ["multi-ring-per-ring", perRing], ["gauge-arc", arc], ["gauge-circle", circle]] as const) {
      write(name, mode, [{ span: 12, spec }]);
    }
    write("radial-progress", mode, radial);
  }
  write("polar-kitchen-sink", "dark", [
    { span: 4, spec: donut }, { span: 4, spec: pie }, { span: 4, spec: multi },
    { span: 6, spec: arc }, { span: 6, spec: radial[0].spec },
  ]);
  return paths;
}
