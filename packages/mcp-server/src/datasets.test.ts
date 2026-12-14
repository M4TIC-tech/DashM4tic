import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, relative, resolve, sep } from "node:path";
import { test, type TestContext } from "node:test";
import { utils, write } from "xlsx";
import { inspectDataset, readDataset, resolveDataset } from "./datasets.js";

function directory(t: TestContext): string {
  const path = mkdtempSync(join(tmpdir(), "m4tic-datasets-"));
  t.after(() => {
    // Recursive cleanup is confined to the explicitly created test directory.
    assert.ok(resolve(path).startsWith(resolve(tmpdir()) + sep));
    assert.ok(basename(path).startsWith("m4tic-datasets-"));
    rmSync(path, { recursive: true, force: true });
  });
  return path;
}

test("JSON summaries count all rows and infer types beyond the three-row sample", (t) => {
  const path = join(directory(t), "sales.json");
  const rows = Array.from({ length: 8 }, (_, index) => ({
    region: `Region ${index}`, revenue: index * 10, active: true,
    date: "2026-12-14", optional: index === 0 ? null : "present",
    mixed: index < 3 ? 1 : "text", empty: null,
  }));
  writeFileSync(path, JSON.stringify(rows));
  const summary = inspectDataset(path);
  assert.equal(summary.rowCount, 8);
  assert.deepEqual(summary.sampleRows, rows.slice(0, 3));
  assert.deepEqual(Object.fromEntries(summary.columns.map(({ name, type }) => [name, type])), {
    region: "string", revenue: "number", active: "boolean", date: "date",
    optional: "string", mixed: "mixed", empty: "null",
  });
  assert.equal("rows" in summary, false);
});

test("CSV handles BOM, quoted commas/newlines, booleans, and leading-zero identifiers", (t) => {
  const path = join(directory(t), "sales.csv");
  writeFileSync(path, '\uFEFFregion,revenue,code,active\r\n"UK, Ireland",875000,00123,TRUE\r\n"North\nAmerica",742000,9007199254740993,false\r\n');
  assert.deepEqual(readDataset(path).rows, [
    { region: "UK, Ireland", revenue: 875000, code: "00123", active: true },
    { region: "North\nAmerica", revenue: 742000, code: "9007199254740993", active: false },
  ]);
});

test("XLSX selects the first populated sheet or a named sheet and normalizes dates", (t) => {
  const path = join(directory(t), "sales.xlsx");
  const workbook = utils.book_new();
  utils.book_append_sheet(workbook, utils.aoa_to_sheet([["region", "revenue"]]), "Empty");
  utils.book_append_sheet(workbook, utils.json_to_sheet([
    { region: "NA", revenue: 875000, date: new Date("2026-12-14T00:00:00Z") },
  ]), "Sales");
  utils.book_append_sheet(workbook, utils.json_to_sheet([{ region: "EMEA", revenue: 742000 }]), "Europe");
  writeFileSync(path, write(workbook, { type: "buffer", bookType: "xlsx" }));
  const summary = inspectDataset(path);
  assert.equal(summary.sheet, "Sales");
  assert.equal(summary.sampleRows[0].date, "2026-12-14T00:00:00.000Z");
  assert.equal(summary.columns.find(({ name }) => name === "date")?.type, "date");
  const europe = inspectDataset(path, "Europe");
  assert.equal(europe.sheet, "Europe");
  assert.notEqual(europe.dataRef, summary.dataRef);
  assert.equal(resolveDataset(europe.dataRef)[0].region, "EMEA");
  assert.throws(() => inspectDataset(path, "Empty"), /sheet is empty/u);
  assert.throws(() => inspectDataset(path, "Missing"), /Worksheet "Missing" not found/u);
});

test("relative paths resolve from process.cwd and direct paths need no registration", (t) => {
  const path = join(directory(t), "relative.json");
  writeFileSync(path, JSON.stringify([{ label: "NA", value: 10 }]));
  const input = relative(process.cwd(), path);
  assert.equal(readDataset(input).path, path);
  assert.deepEqual(resolveDataset(input), [{ label: "NA", value: 10 }]);
});

test("named datasets are stable source descriptors, not stale cached rows", (t) => {
  const path = join(directory(t), "sales.json");
  writeFileSync(path, '[{"label":"NA","value":1}]');
  const summary = inspectDataset(path);
  assert.equal(inspectDataset(path).dataRef, summary.dataRef);
  writeFileSync(path, '[{"label":"NA","value":2}]');
  assert.equal(resolveDataset(summary.dataRef)[0].value, 2);
});

test("summaries return at most three bounded samples and mark truncation", (t) => {
  const path = join(directory(t), "long.json");
  writeFileSync(path, JSON.stringify(Array.from({ length: 25 }, (_, index) => ({
    text: index < 3 ? "x".repeat(2000) : `secret-row-${index}`,
  }))));
  const summary = inspectDataset(path);
  assert.equal(summary.sampleRows.length, 3);
  assert.equal(summary.rowCount, 25);
  assert.equal(summary.sampleTruncated, true);
  assert.ok(String(summary.sampleRows[0].text).length <= 257);
  assert.doesNotMatch(JSON.stringify(summary), /secret-row/u);
});

test("missing files, invalid JSON, nested cells, and unsupported formats report clear errors", (t) => {
  const root = directory(t);
  assert.throws(() => inspectDataset(join(root, "missing.xlsx")), /Dataset file not found:.*Check the path/u);
  assert.throws(() => inspectDataset(join(root, "sales.txt")), /Unsupported dataset file type/u);
  const path = join(root, "bad.json");
  for (const content of ["{broken", '{"rows":[]}', "[1,2]", "[null]"]) {
    writeFileSync(path, content);
    assert.throws(() => inspectDataset(path), /Expected an array of flat records/u);
  }
  writeFileSync(path, '[{"nested":{"a":1}}]');
  assert.throws(() => inspectDataset(path), /flat records/u);
  assert.throws(() => inspectDataset(path, "Sales"), /only supported for .xlsx/u);
});

test("empty datasets and missing JSON fields have predictable summaries", (t) => {
  const path = join(directory(t), "empty.json");
  writeFileSync(path, "[]");
  assert.deepEqual(inspectDataset(path).columns, []);
  assert.equal(inspectDataset(path).rowCount, 0);
  writeFileSync(path, '[{"a":1},{"b":false}]');
  assert.deepEqual(readDataset(path).rows, [{ a: 1, b: null }, { a: null, b: false }]);
});

test("empty CSV and duplicate or blank headers are rejected", (t) => {
  const path = join(directory(t), "bad.csv");
  for (const text of ["", "region,revenue\n"]) {
    writeFileSync(path, text);
    assert.throws(() => inspectDataset(path), /sheet is empty/u);
  }
  for (const text of ["region,region\nNA,1\n", ",revenue\nNA,1\n"]) {
    writeFileSync(path, text);
    assert.throws(() => inspectDataset(path), /headers must be non-empty and unique/u);
  }
  assert.throws(() => inspectDataset(path, "Sales"), /only supported for .xlsx/u);
});

test("existing fixture names still resolve, while unknown references fail explicitly", () => {
  const fixtures = { "query.revenue_by_region": [{ region: "NA", revenue: 1 }] };
  assert.deepEqual(resolveDataset("query.revenue_by_region", fixtures), fixtures["query.revenue_by_region"]);
  assert.throws(() => resolveDataset("dataset.unregistered"), /Unknown dataset reference/u);
  assert.throws(() => resolveDataset("bad", { bad: false } as unknown as Record<string, unknown[]>), /not an array/u);
});
