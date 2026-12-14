import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve, sep } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { utils, write } from "xlsx";

test("compiled MCP inspects files and saves nested dataset previews without returning HTML", async (t) => {
  const directory = mkdtempSync(join(tmpdir(), "m4tic-preview-"));
  t.after(() => {
    assert.ok(resolve(directory).startsWith(resolve(tmpdir()) + sep));
    assert.ok(basename(directory).startsWith("m4tic-preview-"));
    rmSync(directory, { recursive: true, force: true });
  });
  const data = join(directory, "data");
  mkdirSync(data);
  const rows = Array.from({ length: 25 }, (_, index) => ({ region: `Region ${index + 1}`, revenue: (index + 1) * 1000 }));
  writeFileSync(join(data, "sales.json"), JSON.stringify(rows));
  writeFileSync(join(data, "sales.csv"), "region,revenue\n" + rows.map((row) => `${row.region},${row.revenue}`).join("\n"));
  const workbook = utils.book_new();
  utils.book_append_sheet(workbook, utils.json_to_sheet(rows), "Sales");
  utils.book_append_sheet(workbook, utils.aoa_to_sheet([["region", "revenue"]]), "Empty");
  writeFileSync(join(data, "sales.xlsx"), write(workbook, { type: "buffer", bookType: "xlsx" }));
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL("../dist/index.js", import.meta.url))],
    cwd: directory,
    stderr: "pipe",
  });
  let stderr = "";
  transport.stderr?.on("data", (chunk) => { stderr += String(chunk); });
  const client = new Client({ name: "dataset-preview-test", version: "1.0.0" });
  async function call(name: string, args: Record<string, unknown>, error = false) {
    const result = CallToolResultSchema.parse(await client.callTool({ name, arguments: args }));
    assert.equal(Boolean(result.isError), error);
    assert.equal(result.content.length, 1);
    const content = result.content[0];
    assert.equal(content.type, "text");
    assert.ok(content.type === "text");
    assert.doesNotMatch(content.text, /<!doctype|<html|\n\s+at /iu);
    return content.text;
  }
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map((tool) => tool.name).sort(), [
      "get_contract", "inspect_dataset", "list_components", "render_preview", "validate_spec",
    ]);
    const contract = JSON.parse(await call("get_contract", { name: "ChartCard" }));
    assert.equal(contract.example.props.dataRef, "query.revenue_by_region");
    assert.ok(contract.schema.properties.props.anyOf.some((branch: { required: string[] }) => branch.required.includes("dataRef")));
    let dataRef = "";
    for (const extension of ["json", "csv", "xlsx"]) {
      const summary = JSON.parse(await call("inspect_dataset", { path: `./data/sales.${extension}` }));
      assert.equal(summary.rowCount, 25);
      assert.equal(summary.sampleRows.length, 3);
      assert.deepEqual(summary.columns, [{ name: "region", type: "string" }, { name: "revenue", type: "number" }]);
      assert.doesNotMatch(JSON.stringify(summary), /Region 4"/u);
      dataRef = summary.dataRef;
    }
    const specs = [{ component: "DashboardGrid", props: { children: [
      { span: 8, spec: { component: "ChartCard", props: {
        title: "Imported Revenue", type: "bar", dataRef, labelKey: "region", valueKey: "revenue", format: "currency",
      } } },
      { span: 4, spec: { component: "DataTable", props: {
        dataRef: "./data/sales.csv", columns: [
          { key: "region", label: "Region", type: "string" }, { key: "revenue", label: "Revenue", type: "currency" },
        ], pageSize: 10,
      } } },
    ] } }];
    const args = { specs, brandId: "__dataset_test_default__", mode: "dark" };
    assert.equal(JSON.parse(await call("validate_spec", args)).ok, true);
    const expectedPath = join(directory, "output", "dashboard-preview.html");
    const response = await call("render_preview", args);
    assert.equal(response, `Success: Dashboard rendered and saved to ${expectedPath}`);
    const html = readFileSync(expectedPath, "utf-8");
    assert.match(html, /^<!doctype html>/u);
    assert.match(html, /--brand-color-background:#0f172a;/u);
    assert.match(html, /Imported Revenue/u);
    assert.equal((html.match(/<rect\b/gu) ?? []).length, 25);
    assert.match(html, /Page 1 of 3/u);
    assert.ok(response.length < 300);

    const missing = await call("inspect_dataset", { path: "./data/missing.xlsx" }, true);
    assert.match(missing, /^Error: Dataset file not found:.*Check the path/u);
    assert.match(await call("inspect_dataset", { path: "./data/sales.xlsx", sheet: "Empty" }, true), /sheet is empty/u);
    assert.match(await call("inspect_dataset", { path: "./data/sales.xlsx", sheet: "Unknown" }, true), /not found/u);
    writeFileSync(join(data, "bad.json"), "{not json}");
    assert.match(await call("inspect_dataset", { path: "./data/bad.json" }, true), /Invalid JSON dataset/u);
    const badSpecs = [{ component: "DataTable", props: {
      dataRef: "./data/missing.xlsx", columns: [{ key: "region", label: "Region", type: "string" }],
    } }];
    assert.match(await call("render_preview", { ...args, specs: badSpecs }, true), /Dataset file not found/u);
    assert.equal(readFileSync(expectedPath, "utf-8"), html, "failed renders must not replace the last successful preview");
    assert.doesNotMatch(stderr, /<!doctype|<html|\n\s+at /iu);
  } finally {
    await client.close();
  }
});
