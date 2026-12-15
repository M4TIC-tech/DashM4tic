import { z } from "zod";

const chartProps = z.object({
  title: z.string().optional(),
  type: z.enum(["bar", "line"]),
  height: z.number().int().positive().max(600).default(400),
  format: z.enum(["currency", "percent", "number"]).default("number"),
  sort: z.enum(["none", "asc", "desc"]).default("desc"),
  showLabels: z.boolean().default(true),
  interactive: z.boolean().optional(),
});

export const ChartCardSpec = z.object({
  component: z.literal("ChartCard"),
  // Both the runtime validator and exported JSON Schema expose these alternatives.
  props: z.union([
    chartProps.extend({
      data: z.array(z.object({ label: z.string(), value: z.number() })).min(1).max(50),
      dataRef: z.never().optional(),
    }),
    chartProps.extend({
      data: z.never().optional(),
      dataRef: z.string().min(1).describe("A named dataset or JSON/CSV/XLSX file path. Resolved data must contain 1–50 points."),
      labelKey: z.string().min(1).default("label"),
      valueKey: z.string().min(1).default("value"),
      // Prevent this branch from stripping series bindings and accepting them as a simple reference.
      x: z.never().optional(),
      y: z.never().optional(),
      seriesBy: z.never().optional(),
      aggregate: z.never().optional(),
    }),
    chartProps.extend({
      data: z.never().optional(),
      dataRef: z.union([z.string().min(1), z.array(z.string().min(1)).min(1)])
        .describe("Named datasets or JSON/CSV/XLSX paths. Multiple references require controls: true. Up to 50 aggregated points per series."),
      x: z.string().min(1).describe("Numeric or ISO date/time X-axis column; points are always sorted by X."),
      y: z.string().min(1),
      seriesBy: z.string().min(1).optional(),
      aggregate: z.enum(["sum", "avg", "count", "min", "max"]).default("sum")
        .describe("Combines duplicate X values within each series. Count counts rows; other operations require numeric Y values."),
      labelKey: z.never().optional(),
      valueKey: z.never().optional(),
      controls: z.boolean().optional(),
    }).refine((props) => !Array.isArray(props.dataRef) || props.dataRef.length <= 1 || props.controls === true,
      { message: "multiple dataRefs require controls: true", path: ["dataRef"] }),
  ]),
});

export type ChartCardSpec = z.infer<typeof ChartCardSpec>;

export const chartCardContract = {
  name: "ChartCard" as const,
  spec: ChartCardSpec,
  tokenBudget: 250,
  brandDeps: [
    "color.surface",
    "color.text",
    "color.border",
    "color.accent",
    "color.muted",
    "space.*",
    "font.body",
    "font.heading",
  ],
  description:
    "Render an SVG bar or line chart. Use dataRef with x/y, optional seriesBy, and aggregate (sum/avg/count/min/max) for numeric/time series; X is sorted ascending and defaults to sum per point. Or use simple labelKey/valueKey references or legacy inline data. One source only; cap at 50 aggregated points per series.",
  example: {
    component: "ChartCard",
    props: {
      title: "Revenue by Region",
      type: "bar",
      dataRef: "query.revenue_by_region",
      labelKey: "region",
      valueKey: "revenue",
      height: 400,
      format: "currency",
      sort: "desc",
      showLabels: true,
    },
  } satisfies ChartCardSpec,
};

export type ChartCardContract = typeof chartCardContract;
