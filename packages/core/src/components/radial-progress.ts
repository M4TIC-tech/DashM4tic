import { z } from "zod";

export const RadialProgressSpec = z.object({
  component: z.literal("RadialProgress"),
  props: z.object({
    value: z.number().finite().nonnegative(),
    max: z.number().finite().positive().default(100),
    label: z.string().optional(),
    unit: z.string().default("%"),
    thickness: z.number().positive().lt(44).default(4.4)
      .describe("Ring thickness in the 100-unit SVG viewBox; default 4.4 (10% of radius)."),
    tone: z.enum(["accent", "success", "warning", "danger"]).default("accent"),
    size: z.number().int().positive().max(600).default(400),
  }).refine((props) => props.value <= props.max, { path: ["value"], message: "RadialProgress value must be between 0 and max" }),
});

export type RadialProgressSpec = z.infer<typeof RadialProgressSpec>;
export const radialProgressContract = {
  name: "RadialProgress" as const, spec: RadialProgressSpec, tokenBudget: 100,
  brandDeps: ["color.surface", "color.text", "color.border", "color.accent", "color.muted", "space.*", "font.body", "font.heading"],
  description: "Render a full-circle progress ring with a neutral track and one semantic tone. Value must be in [0,max], max defaults to 100. Center displays the raw value and unit (default %); no ticks or segments. Thickness defaults to 4.4 SVG units.",
  example: { component: "RadialProgress", props: { value: 75, label: "Quarterly target", tone: "accent" } } satisfies z.input<typeof RadialProgressSpec>,
};
export type RadialProgressContract = typeof radialProgressContract;
