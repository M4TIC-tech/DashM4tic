import { z } from "zod";

export const MultiRingDonutSpec = z.object({
  component: z.literal("MultiRingDonut"),
  props: z.object({
    rings: z.array(z.object({
      label: z.string().optional(),
      segments: z.array(z.object({ label: z.string(), value: z.number().positive() })).min(2).max(6),
    })).min(1).max(4),
    centerLabel: z.string().optional(),
    centerValue: z.string().optional(),
    format: z.enum(["number", "currency", "percent"]).default("number"),
    legendMode: z.enum(["shared", "perRing"]).default("shared"),
    size: z.number().int().positive().max(600).default(400),
  }),
});

export type MultiRingDonutSpec = z.infer<typeof MultiRingDonutSpec>;
export const multiRingDonutContract = {
  name: "MultiRingDonut" as const, spec: MultiRingDonutSpec, tokenBudget: 240,
  brandDeps: ["color.surface", "color.text", "color.border", "color.accent", "color.muted", "space.*", "font.body", "font.heading"],
  description: "Render 1-4 concentric rings, outermost first, with 2-6 positive segments each. Matching labels share colors; the 8-color palette cycles after eight unique labels. Shared legend includes ring hints; perRing groups legends. Optional center text. No callouts.",
  example: { component: "MultiRingDonut", props: {
    rings: [
      { label: "Current", segments: [{ label: "Direct", value: 60 }, { label: "Partner", value: 40 }] },
      { label: "Previous", segments: [{ label: "Direct", value: 45 }, { label: "Partner", value: 55 }] },
    ], centerLabel: "Revenue mix", centerValue: "$1.2M",
  } } satisfies z.input<typeof MultiRingDonutSpec>,
};
export type MultiRingDonutContract = typeof multiRingDonutContract;
