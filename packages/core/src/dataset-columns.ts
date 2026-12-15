export type DatasetColumn = {
  name: string;
  type: "string" | "number" | "boolean" | "date" | "null" | "mixed";
};

/** Shared with dataset inspection and embedded controls; nulls do not mask a column's type. */
export function inferDatasetColumns(
  rows: Record<string, unknown>[],
  names = [...new Set(rows.flatMap((row) => Object.keys(row)))],
): DatasetColumn[] {
  return names.map((name) => {
    const types = new Set<DatasetColumn["type"]>();
    for (const row of rows) {
      const value = row[name];
      if (value === null || value === undefined) continue;
      if (value instanceof Date && Number.isFinite(value.getTime())) { types.add("date"); continue; }
      if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}(?:T.*)?$/u.test(value)) {
        const date = new Date(value);
        if (Number.isFinite(date.getTime()) && date.toISOString().startsWith(value.slice(0, 10))) {
          types.add("date"); continue;
        }
      }
      types.add(typeof value === "string" || typeof value === "number" || typeof value === "boolean" ? typeof value as "string" | "number" | "boolean" : "mixed");
    }
    return { name, type: types.size === 0 ? "null" : types.size === 1 ? [...types][0] : "mixed" };
  });
}
