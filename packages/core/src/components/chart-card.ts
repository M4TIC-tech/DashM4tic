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
      type: z.enum(["line", "bar", "area", "combo", "scatter", "bubble"]).default("bar"),
      stacked: z.boolean().optional().describe("Stack bar/area series. Interactive legends work; no line/bar type toggle."),
      normalized: z.boolean().optional().describe("With stacked:true, normalize each X to 100%; requires non-negative values."),
      orientation: z.enum(["vertical", "horizontal"]).optional().describe("Bar only. Defaults to vertical."),
      y2: z.string().min(1).optional().describe("Combo only: numeric line measure, aggregated across all rows per X on the shared Y axis."),
      sizeKey: z.string().min(1).optional().describe("Bubble only: non-negative numeric size column."),
    }).refine((props) => !Array.isArray(props.dataRef) || props.dataRef.length <= 1 || props.controls === true,
      { message: "multiple dataRefs require controls: true", path: ["dataRef"] })
      .superRefine((props, ctx) => {
        if (props.normalized && !props.stacked) ctx.addIssue({ code: "custom", message: "normalized requires stacked: true", path: ["normalized"] });
        if (props.stacked && props.type !== "bar" && props.type !== "area") ctx.addIssue({ code: "custom", message: "stacked is supported only for bar/area", path: ["stacked"] });
        if (props.orientation !== undefined && props.type !== "bar") ctx.addIssue({ code: "custom", message: "orientation is supported only for bar", path: ["orientation"] });
        if (props.type === "combo" ? props.y2 === undefined : props.y2 !== undefined) ctx.addIssue({ code: "custom", message: props.type === "combo" ? "combo requires y2" : "y2 is supported only for combo", path: ["y2"] });
        if (props.type === "bubble" ? props.sizeKey === undefined : props.sizeKey !== undefined) ctx.addIssue({ code: "custom", message: props.type === "bubble" ? "bubble requires sizeKey" : "sizeKey is supported only for bubble", path: ["sizeKey"] });
        if (props.controls && (props.type === "scatter" || props.type === "bubble")) ctx.addIssue({ code: "custom", message: "controls are not supported for scatter/bubble in this release", path: ["controls"] });
      }),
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
    "Render SVG line/bar/area/combo/scatter/bubble charts from dataRef with x/y. Optional seriesBy, aggregate, stacked/normalized, bar orientation, combo y2, or bubble sizeKey. Limits: 50 aggregated points per series; scatter 200 total, bubble 100 total (no aggregation). Controls support line/bar/area/combo and modifiers; scatter/bubble reject controls. Interactive legends work for all; only unmodified line/bar have a type toggle. Legacy inline/simple references remain line/bar.",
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
