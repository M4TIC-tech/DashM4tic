import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { extname, resolve } from "node:path";
import { read, utils } from "xlsx";

type Cell = string | number | boolean | null;
type Row = Record<string, Cell>;
type ColumnType = "string" | "number" | "boolean" | "date" | "null" | "mixed";
type Source = { path: string; sheet?: string };
const registry = new Map<string, Source>();
const numericText = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:e[+-]?\d+)?$/iu;

function cell(value: unknown, csv = false): Cell {
  if (value === null || value === undefined) return null;
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.toISOString();
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    if (csv) {
      if (/^(true|false)$/iu.test(value)) return value.toLowerCase() === "true";
      const number = Number(value);
      // Keep identifiers such as 00123 and integers beyond safe precision as text.
      if (numericText.test(value) && Number.isFinite(number) &&
          (!Number.isInteger(number) || Number.isSafeInteger(number))) return number;
    }
    return value;
  }
  throw new Error("Datasets must contain flat records with text, finite numbers, booleans, dates, or null cells.");
}

function columnType(values: Cell[]): ColumnType {
  const types = new Set(values.filter((value) => value !== null).map((value) => {
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}(?:T.*)?$/u.test(value)) {
      const date = new Date(value);
      if (Number.isFinite(date.getTime()) && date.toISOString().startsWith(value.slice(0, 10))) return "date";
    }
    return typeof value as "string" | "number" | "boolean";
  }));
  return types.size === 0 ? "null" : types.size === 1 ? [...types][0] : "mixed";
}

/** Read user paths relative to the MCP client's working directory, never the install directory. */
export function readDataset(path: string, sheet?: string) {
  const absolutePath = resolve(process.cwd(), path);
  const extension = extname(absolutePath).toLowerCase();
  if (![".json", ".csv", ".xlsx"].includes(extension)) {
    throw new Error("Unsupported dataset file type. Use .json, .csv, or .xlsx.");
  }
  let bytes: Buffer;
  try {
    bytes = readFileSync(absolutePath);
  } catch (error) {
    const missing = (error as NodeJS.ErrnoException).code === "ENOENT";
    throw new Error(`${missing ? "Dataset file not found" : "Cannot read dataset file"}: ${absolutePath}. Check the path and try again.`);
  }

  let rows: Row[];
  let columns: string[];
  let selectedSheet: string | undefined;
  if (extension === ".json") {
    if (sheet !== undefined) throw new Error("The sheet option is only supported for .xlsx files.");
    let parsed: unknown;
    try { parsed = JSON.parse(bytes.toString("utf-8").replace(/^\uFEFF/u, "")); }
    catch { throw new Error(`Invalid JSON dataset: ${absolutePath}. Expected an array of flat records.`); }
    if (!Array.isArray(parsed) || parsed.some((row) =>
      row === null || typeof row !== "object" || Array.isArray(row))) {
      throw new Error(`Invalid JSON dataset: ${absolutePath}. Expected an array of flat records.`);
    }
    columns = [...new Set(parsed.flatMap((row) => Object.keys(row)))];
    rows = parsed.map((row) => Object.fromEntries(columns.map((key) => [key, cell(row[key])])));
  } else {
    if (extension === ".csv" && sheet !== undefined) {
      throw new Error("The sheet option is only supported for .xlsx files.");
    }
    let workbook;
    try {
      workbook = read(bytes, { type: "buffer", raw: true, cellDates: true, cellFormula: false, cellHTML: false });
    } catch {
      throw new Error(`Cannot parse dataset: ${absolutePath}. Check the file format.`);
    }
    if (sheet !== undefined && !Object.hasOwn(workbook.Sheets, sheet)) {
      throw new Error(`Worksheet "${sheet}" not found in ${absolutePath}. Check the sheet name.`);
    }
    let matrix: unknown[][] = [];
    for (const name of sheet === undefined ? workbook.SheetNames : [sheet]) {
      matrix = utils.sheet_to_json<unknown[]>(workbook.Sheets[name], { header: 1, raw: true, defval: null, blankrows: false });
      if (matrix.length > 1) { selectedSheet = name; break; }
    }
    if (matrix.length < 2) {
      throw new Error(`Dataset sheet is empty${sheet ? ` ("${sheet}")` : ""}: ${absolutePath}. Provide a header row and at least one data row.`);
    }
    columns = matrix[0].map((value) => value === null || value === undefined ? "" : String(value).trim());
    if (columns.some((key) => key.length === 0) || new Set(columns).size !== columns.length) {
      throw new Error(`Dataset headers must be non-empty and unique: ${absolutePath}.`);
    }
    rows = matrix.slice(1).map((values) => Object.fromEntries(
      columns.map((key, index) => [key, cell(values[index], extension === ".csv")]),
    ));
  }
  return {
    path: absolutePath,
    sheet: extension === ".xlsx" ? selectedSheet : undefined,
    rows,
    columns: columns.map((name) => ({ name, type: columnType(rows.map((row) => row[name])) })),
  };
}

export function inspectDataset(path: string, sheet?: string) {
  const dataset = readDataset(path, sheet);
  const dataRef = `dataset.${createHash("sha256").update(JSON.stringify([dataset.path, dataset.sheet])).digest("hex").slice(0, 12)}`;
  // Names retain source descriptors only. Re-inspect after restarting the server.
  registry.set(dataRef, { path: dataset.path, sheet: dataset.sheet });
  let sampleTruncated = false;
  const sampleRows = dataset.rows.slice(0, 3).map((row) => Object.fromEntries(
    Object.entries(row).map(([key, value]) => {
      if (typeof value === "string" && value.length > 256) {
        sampleTruncated = true;
        return [key, `${value.slice(0, 256)}…`];
      }
      return [key, value];
    }),
  ));
  return {
    dataRef, columns: dataset.columns, rowCount: dataset.rows.length, sampleRows,
    ...(dataset.sheet === undefined ? {} : { sheet: dataset.sheet }),
    ...(sampleTruncated ? { sampleTruncated: true } : {}),
  };
}

export function resolveDataset(ref: string, fixtures: Record<string, unknown[]> = {}): Record<string, unknown>[] {
  const source = registry.get(ref);
  if (source) return readDataset(source.path, source.sheet).rows;
  if (Object.hasOwn(fixtures, ref)) {
    if (!Array.isArray(fixtures[ref])) throw new Error(`Dataset at ${ref} is not an array.`);
    return fixtures[ref] as Record<string, unknown>[];
  }
  if ([".json", ".csv", ".xlsx"].includes(extname(ref).toLowerCase())) return readDataset(ref).rows;
  throw new Error(`Unknown dataset reference: ${ref}. Inspect the file again or provide its .json, .csv, or .xlsx path.`);
}
