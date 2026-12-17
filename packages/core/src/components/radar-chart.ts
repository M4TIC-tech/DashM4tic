import { z } from "zod";

export const RadarChartSpec = z.object({
  component: z.literal("RadarChart"),
  props: z.object({
    title: z.string().optional(),
    axes: z.array(z.string().min(1)).min(3).max(8),
    series: z.array(z.object({
      name: z.string().min(1),
      values: z.array(z.number().finite()).min(3).max(8),
    })).min(1).max(6),
    max: z.number().positive().optional(),
    min: z.number().optional(),
    format: z.enum(["number", "currency", "percent"]).default("number"),
    showLegend: z.boolean().default(true),
    showAxisValues: z.boolean().default(true),
    size: z.number().min(120).max(640).optional(),
  }).superRefine((props, ctx) => {
    props.series.forEach((series, index) => {
      if (series.values.length !== props.axes.length) ctx.addIssue({ code: "custom", path: ["series", index, "values"],
        message: `RadarChart series[${index}] values must match ${props.axes.length} axes` });
      if (series.values.some((value) => value < 0)) ctx.addIssue({ code: "custom", path: ["series", index, "values"],
        message: `RadarChart series[${index}] values must be >= 0` });
    });
    if (props.max !== undefined && props.series.some((series) => series.values.some((value) => value > props.max!))) {
      ctx.addIssue({ code: "custom", path: ["max"], message: "RadarChart max must be >= every value" });
    }
    if (props.min !== undefined && props.min !== 0) ctx.addIssue({ code: "custom", path: ["min"],
      message: "RadarChart min must be 0 in this release" });
  }),
});

export type RadarChartSpec = z.infer<typeof RadarChartSpec>;
export const radarChartContract = {
  name: "RadarChart" as const, spec: RadarChartSpec, tokenBudget: 250,
  brandDeps: ["color.surface", "color.text", "color.border", "color.accent", "color.muted", "space.*", "font.body", "font.heading"],
  description: "Render a server-side SVG radar chart from inline series: 3-8 axes, 1-6 series, one non-negative value per axis. Optional max covers all values; min is 0. No dataRef or client JavaScript.",
  example: { component: "RadarChart", props: {
    title: "Performance", axes: ["Revenue", "Profit", "Growth", "Retention", "NPS"],
    series: [{ name: "2026", values: [85, 72, 90, 80, 78] }, { name: "2025", values: [72, 66, 75, 78, 70] }], max: 100,
  } } satisfies z.input<typeof RadarChartSpec>,
};
export type RadarChartContract = typeof radarChartContract;
