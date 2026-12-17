import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { z } from "zod";
import { DashboardGridSpec, loadBrand } from "../packages/core/src/index.js";
import { renderShell } from "../packages/renderer-html/src/index.js";
import { loadBrandById } from "../packages/mcp-server/src/resources.js";
import { inspectDataset, resolveDataset } from "../packages/mcp-server/src/datasets.js";
import { writePhase1Fixtures } from "./phase1.js";
import { writePhase2Fixtures } from "./phase2.js";
import { writePhase3Fixtures } from "./phase3.js";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const lightBrand = loadBrand(join(repoRoot, "examples", "brand-configs", "acme.json"));
const darkBrand = loadBrand(join(repoRoot, "examples", "brand-configs", "acme-dark.json"));
const fixtures: Record<string, unknown[]> = JSON.parse(
  readFileSync(join(repoRoot, "examples", "fixtures", "revenue.json"), "utf-8"),
);
const revenue = inspectDataset(join(repoRoot, "examples", "fixtures", "revenue.csv"));
fixtures[revenue.dataRef] = resolveDataset(revenue.dataRef);
const countryRevenue = inspectDataset(join(repoRoot, "examples", "fixtures", "revenue-by-country-by-month.csv"));
fixtures[countryRevenue.dataRef] = resolveDataset(countryRevenue.dataRef);
const controlsRevenue = inspectDataset(join(repoRoot, "examples", "fixtures", "revenue-controls.csv"));
const alternateRevenue = inspectDataset(join(repoRoot, "examples", "fixtures", "revenue-controls-alternate.csv"));
fixtures[controlsRevenue.dataRef] = resolveDataset(controlsRevenue.dataRef);
fixtures[alternateRevenue.dataRef] = resolveDataset(alternateRevenue.dataRef);
const specs = [
  {
    component: "DashboardGrid",
    props: {
      gap: "md",
      children: [
        {
          span: 4,
          spec: {
            component: "MetricCard",
            props: {
              label: "Total Revenue",
              value: 1284500,
              format: "currency",
              trend: { direction: "up", value: 12.4 },
              comparison: "vs. same period last year",
            },
          },
        },
        {
          span: 4,
          spec: {
            component: "MetricCard",
            props: {
              label: "Average Deal Size",
              value: 48200,
              format: "currency",
              trend: { direction: "flat" },
              comparison: "vs. same period last year",
            },
          },
        },
        {
          span: 4,
          spec: {
            component: "MetricCard",
            props: {
              label: "Conversion Rate",
              value: 3.2,
              format: "percent",
              trend: { direction: "down", value: 1.2 },
              comparison: "vs. same period last year",
            },
          },
        },
        {
          span: 8,
          spec: {
            component: "ChartCard",
            props: {
              title: "Revenue by Region",
              type: "bar",
              dataRef: revenue.dataRef,
              labelKey: "region",
              valueKey: "revenue",
              format: "currency",
              sort: "desc",
              showLabels: true,
            },
          },
        },
        {
          span: 4,
          spec: {
            component: "DonutChart",
            props: {
              title: "Revenue Split",
              data: [
                { label: "NA", value: 875000 },
                { label: "EMEA", value: 742000 },
                { label: "APAC", value: 688000 },
                { label: "LATAM", value: 326000 },
                { label: "DACH", value: 415000 },
              ],
              format: "currency",
            },
          },
        },
        {
          span: 6,
          spec: {
            component: "DataTable",
            props: {
              dataRef: revenue.dataRef,
              columns: [
                { key: "region", label: "Region", type: "string" },
                { key: "revenue", label: "Revenue", type: "currency" },
              ],
              pageSize: 25,
              emptyState: "No revenue data for this period",
            },
          },
        },
        {
          span: 3,
          spec: {
            component: "Leaderboard",
            props: {
              title: "Top Regions",
              items: [
                { label: "North America", value: 875000, trend: "up" },
                { label: "EMEA", value: 742000, trend: "up" },
                { label: "APAC", value: 688000, trend: "flat" },
                { label: "LATAM", value: 326000, trend: "down" },
                { label: "DACH", value: 415000, trend: "up" },
              ],
              format: "currency",
            },
          },
        },
        {
          span: 3,
          spec: {
            component: "ProgressBar",
            props: {
              label: "Q4 Goal Progress",
              value: 1284500,
              max: 2000000,
              format: "currency",
            },
          },
        },
      ],
    },
  },
] satisfies z.input<typeof DashboardGridSpec>[];

const fourRowSpecs: z.input<typeof DashboardGridSpec>[] = structuredClone(specs);
fourRowSpecs[0].props.children.push({
  span: 12,
  spec: {
    component: "ChartCard",
    props: {
      title: "Fourth Row — Quarterly Revenue",
      type: "line",
      format: "currency",
      sort: "none",
      data: [
        { label: "Q1", value: 875000 },
        { label: "Q2", value: 1040000 },
        { label: "Q3", value: 1190000 },
        { label: "Q4", value: 1284500 },
      ],
    },
  },
});
const fixedSpecs: z.input<typeof DashboardGridSpec>[] = structuredClone(fourRowSpecs);
fixedSpecs[0].props.height = "500px";

// All demo inputs remain MCP-reachable. Defensive inputs live only in renderer tests.
const donutFixtures = [
  { name: "donut-50-50", title: "Equal Halves", values: [50, 50] },
  { name: "donut-three-unequal", title: "Three Unequal Slices", values: [20, 30, 50] },
].map(({ name, title, values }) => ({
  name,
  specs: [{
    component: "DashboardGrid",
    props: {
      children: [{
        span: 12,
        spec: {
          component: "DonutChart",
          props: {
            title,
            format: "percent",
            data: values.map((value, index) => ({ label: `Category ${index + 1}`, value })),
          },
        },
      }],
    },
  }] satisfies z.input<typeof DashboardGridSpec>[],
}));
const paginationSpecs = [{
  component: "DashboardGrid",
  props: {
    children: [{
      span: 12,
      spec: {
        component: "DataTable",
        props: {
          dataRef: "query.revenue_by_region",
          columns: [
            { key: "region", label: "Region", type: "string" },
            { key: "revenue", label: "Revenue", type: "currency" },
          ],
          pageSize: 10,
        },
      },
    }],
  },
}] satisfies z.input<typeof DashboardGridSpec>[];
const previews: {
  name: string;
  specs: z.input<typeof DashboardGridSpec>[];
  fixtures?: Record<string, unknown[]>;
  defaultTheme?: boolean;
}[] = [
  { name: "preview", specs },
  ...[false, true].map((multiple) => ({
    name: multiple ? "chart-dataset-picker" : "chart-controls",
    specs: [{ component: "DashboardGrid" as const, props: { children: [{ span: 12, spec: {
      component: "ChartCard" as const, props: {
        title: "Explore Revenue, Units, and Profit", type: "line" as const, controls: true,
        dataRef: multiple ? [controlsRevenue.dataRef, alternateRevenue.dataRef] : controlsRevenue.dataRef,
        x: "date", y: "revenue", seriesBy: "country", aggregate: "sum" as const,
        format: "currency" as const, showLabels: false,
      },
    } }] } }],
  })),
  {
    name: "chart-interactive",
    specs: [{ component: "DashboardGrid", props: { children: [{ span: 12, spec: {
      component: "ChartCard", props: {
        title: "Interactive Monthly Revenue", type: "line", dataRef: countryRevenue.dataRef,
        x: "date", y: "revenue", seriesBy: "country", aggregate: "sum", format: "currency",
        interactive: true, showLabels: false,
      },
    } }] } }],
  },
  {
    name: "table-filterable",
    specs: [{ component: "DashboardGrid", props: { children: [{ span: 12, spec: {
      component: "DataTable", props: {
        dataRef: "query.revenue_by_region", filterable: true, pageSize: 10,
        columns: [
          { key: "region", label: "Region", type: "string", sortable: true },
          { key: "revenue", label: "Revenue", type: "currency", sortable: true },
        ],
      },
    } }] } }],
  },
  ...(["line", "bar"] as const).map((type) => ({
    name: `chart-series-${type}`,
    specs: [{ component: "DashboardGrid" as const, props: { children: [{
      span: 12,
      spec: { component: "ChartCard" as const, props: {
        title: "Monthly Revenue by Country", type, dataRef: countryRevenue.dataRef,
        x: "date", y: "revenue", seriesBy: "country", aggregate: "sum" as const,
        format: "currency" as const, showLabels: false,
      } },
    }] } }],
  })),
  { name: "dashboard-four-rows-no-height", specs: fourRowSpecs },
  { name: "dashboard-four-rows-fixed", specs: fixedSpecs },
  ...donutFixtures,
  { name: "table-pagination", specs: paginationSpecs },
  {
    name: "table-single-page",
    specs: paginationSpecs,
    fixtures: { ...fixtures, "query.revenue_by_region": fixtures["query.revenue_by_region"].slice(0, 5) },
  },
];
// Phase 0 fixtures deliberately omit brand overrides to show the renderer's new defaults.
// The existing previews above continue to exercise the Acme brand's precedence.
const phase0Components = [
  { name: "metric", children: specs[0].props.children.slice(0, 3) },
  { name: "chart-bar", children: [specs[0].props.children[3]] },
  { name: "chart-line", children: [fourRowSpecs[0].props.children.at(-1)!] },
  { name: "donut", children: [specs[0].props.children[4]] },
  { name: "leaderboard", children: [specs[0].props.children[6]] },
  { name: "progress", children: [specs[0].props.children[7]] },
];
previews.push(...phase0Components.map(({ name, children }) => ({
  name: `phase0-${name}`, defaultTheme: true,
  specs: [{ component: "DashboardGrid" as const, props: { children } }],
})));
for (const [source, name] of [
  ["table-filterable", "table"], ["chart-series-line", "chart-multi-series"],
  ["chart-controls", "chart-controls"], ["chart-dataset-picker", "dataset-picker"],
]) {
  const preview = previews.find((entry) => entry.name === source)!;
  previews.push({ ...preview, name: `phase0-${name}`, defaultTheme: true });
}
const outputDir = join(repoRoot, "examples", "out");
mkdirSync(outputDir, { recursive: true });
const outputPaths: string[] = [];

for (const brand of [lightBrand, darkBrand]) {
  for (const preview of previews) {
    const previewBrand = preview.defaultTheme ? { id: `phase0-${brand.mode}`, mode: brand.mode } : brand;
    const html = renderShell(preview.specs, previewBrand, preview.fixtures ?? fixtures);
    const outputPath = join(outputDir, `${preview.name}-${brand.mode}.html`);
    writeFileSync(outputPath, html, "utf-8");
    outputPaths.push(outputPath);
  }
}

// This is a top-level MCP request: mode is alongside specs and brandId, not a component prop.
const darkRequest = { specs: fourRowSpecs, brandId: "__default_from_spec__", mode: "dark" as const };
const fromSpecBrand = loadBrandById(darkRequest.brandId, darkRequest.mode);
if (fromSpecBrand.mode !== "dark") throw new Error("The mode fixture must use the dark fallback.");
const fromSpecPath = join(outputDir, "dashboard-four-rows-no-height-dark-from-spec.html");
writeFileSync(fromSpecPath, renderShell(darkRequest.specs, fromSpecBrand, fixtures), "utf-8");
outputPaths.push(fromSpecPath);

outputPaths.push(...writePhase1Fixtures(repoRoot));
outputPaths.push(...writePhase2Fixtures(repoRoot));
outputPaths.push(...writePhase3Fixtures(repoRoot));
console.log(outputPaths.map((path) => `Preview written to ${path}`).join("\n"));
