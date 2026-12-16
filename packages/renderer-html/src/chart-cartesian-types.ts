import type { ChartControlConfig } from "./chart-controls-svg.js";

export type CartesianConfig = Omit<ChartControlConfig, "type"> & {
  type: "line" | "bar" | "area" | "combo" | "scatter" | "bubble";
  stacked?: boolean; normalized?: boolean; orientation?: "vertical" | "horizontal";
  y2?: string; sizeKey?: string;
};
export type CartesianPoint = { x: string | number; y: number; size?: number };
export type CartesianSeries = { name: string; points: CartesianPoint[] };
export type CartesianModel = {
  series: CartesianSeries[]; overlay?: CartesianSeries;
  axes: (string | number)[]; kind: "number" | "date" | "category";
};

/** False/absent modifiers deliberately keep the released renderer and its bytes. */
export function dkIsCartesian(config: { type?: string; stacked?: boolean; normalized?: boolean; orientation?: string }): boolean {
  return (config.type !== undefined && config.type !== "line" && config.type !== "bar") || config.stacked === true ||
    config.normalized === true || config.orientation === "horizontal";
}
