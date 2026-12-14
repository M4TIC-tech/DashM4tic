import { z } from "zod";

const chartProps = z.object({
  title: z.string().optional(),
  type: z.enum(["bar", "line"]),
  height: z.number().int().positive().max(600).default(400),
  format: z.enum(["currency", "percent", "number"]).default("number"),
  sort: z.enum(["none", "asc", "desc"]).default("desc"),
  showLabels: z.boolean().default(true),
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
    "Render a bar or line chart as inline SVG. Prefer dataRef with labelKey/valueKey for a named dataset or JSON/CSV/XLSX file. Legacy inline data is supported; provide exactly one source. Cap at 50 points; summarize larger datasets first.",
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
