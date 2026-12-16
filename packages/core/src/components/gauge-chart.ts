import { z } from "zod";

export const GaugeChartSpec = z.object({
  component: z.literal("GaugeChart"),
  props: z.object({
    value: z.number().finite(),
    min: z.number().finite().default(0),
    max: z.number().finite(),
    label: z.string().optional(),
    unit: z.string().optional(),
    format: z.enum(["number", "currency", "percent"]).default("number"),
    segments: z.array(z.object({
      from: z.number().finite(), to: z.number().finite(),
      tone: z.enum(["accent", "success", "warning", "danger"]).optional(),
    })).optional(),
    variant: z.enum(["arc", "circle"]).default("arc"),
    showTicks: z.boolean().default(true),
    showValue: z.boolean().default(true),
    size: z.number().int().positive().max(600).default(400),
  }).superRefine((props, ctx) => {
    if (props.max <= props.min) ctx.addIssue({ code: "custom", path: ["max"], message: "GaugeChart max must be greater than min" });
    if (props.value < props.min || props.value > props.max) ctx.addIssue({ code: "custom", path: ["value"], message: "GaugeChart value must be between min and max" });
    const sorted = (props.segments ?? []).map((segment, index) => ({ ...segment, index })).sort((a, b) => a.from - b.from);
    sorted.forEach((segment, i) => {
      if (segment.from >= segment.to || segment.from < props.min || segment.to > props.max) ctx.addIssue({
        code: "custom", path: ["segments", segment.index], message: "GaugeChart segments require min <= from < to <= max",
      });
      if (i > 0 && sorted[i - 1].to > segment.from) ctx.addIssue({ code: "custom", path: ["segments", segment.index], message: "GaugeChart segments must not overlap" });
    });
  }),
});

export type GaugeChartSpec = z.infer<typeof GaugeChartSpec>;
export const gaugeChartContract = {
  name: "GaugeChart" as const, spec: GaugeChartSpec, tokenBudget: 140,
  brandDeps: ["color.surface", "color.text", "color.border", "color.accent", "color.muted", "space.*", "font.body", "font.heading"],
  description: "Render a semicircle (arc) or full-circle gauge. Value must be in [min,max], with max > min. Optional non-overlapping threshold segments are within the range. Shows value, label, and ticks by default. Uses semantic tones; no JavaScript.",
  example: { component: "GaugeChart", props: { value: 83, max: 100, label: "Capacity", unit: "%",
    segments: [{ from: 0, to: 60, tone: "success" }, { from: 60, to: 85, tone: "warning" }, { from: 85, to: 100, tone: "danger" }],
  } } satisfies z.input<typeof GaugeChartSpec>,
};
export type GaugeChartContract = typeof gaugeChartContract;
