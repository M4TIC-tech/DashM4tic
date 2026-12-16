import type { CartesianConfig, CartesianModel } from "./chart-cartesian-types.js";

/** Diverging stacks keep positive/negative baselines separate; absent points contribute zero. */
export function dkCartesianBands(config: CartesianConfig, model: CartesianModel) {
  const maps = model.series.map((group) => new Map(group.points.map((point) => [point.x, point])));
  const positive = new Map(model.axes.map((x) => [x, 0]));
  const negative = new Map(model.axes.map((x) => [x, 0]));
  return model.series.map((group, index) => ({ name: group.name, points: (config.stacked
    ? model.axes.map((x) => maps[index].get(x) ?? { x, y: 0 }) : group.points).map((point) => {
      let value = point.y;
      if (config.normalized) {
        const values = maps.map((map) => map.get(point.x)?.y ?? 0);
        const max = Math.max(...values) || 1;
        const total = values.reduce((sum, y) => sum + y / max, 0);
        value = total === 0 ? 0 : point.y / max / total * 100;
      }
      const cursor = value >= 0 ? positive : negative;
      const from = config.stacked ? cursor.get(point.x)! : 0;
      const to = from + value;
      if (!Number.isFinite(to)) throw new Error("ChartCard stacked total must be finite.");
      if (config.stacked) cursor.set(point.x, to);
      return { ...point, from, to };
    }) }));
}
