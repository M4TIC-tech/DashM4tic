import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve, sep } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { utils, write } from "xlsx";

async function outputSession(t: TestContext, options: {
  env?: (directory: string) => Record<string, string>;
  deny?: "mkdirSync" | "writeFileSync";
} = {}) {
  const directory = mkdtempSync(join(tmpdir(), "m4tic-output-"));
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) env[key] = value;
  }
  const isolatedTemp = join(directory, "os-temp");
  Object.assign(env, {
    DASHBOARD_KIT_OUTPUT_DIR: "", TEMP: isolatedTemp, TMP: isolatedTemp, TMPDIR: isolatedTemp,
  }, options.env?.(directory));
  const args = [fileURLToPath(new URL("../dist/index.js", import.meta.url))];
  if (options.deny) {
    const preload = join(directory, "deny-cwd-output.mjs");
    const deniedPath = options.deny === "mkdirSync"
      ? join(directory, "output") : join(directory, "output", "dashboard-preview.html");
    // Simulate Windows permission failures without changing real ACLs or relying on chmod.
    writeFileSync(preload, `
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
const original = fs.${options.deny};
fs.${options.deny} = function(path, ...args) {
  if (String(path) === ${JSON.stringify(deniedPath)}) {
    throw Object.assign(new Error("EPERM: simulated unwritable cwd output"), { code: "EPERM" });
  }
  return Reflect.apply(original, fs, [path, ...args]);
};
syncBuiltinESMExports();
`, "utf-8");
    args.unshift("--import", pathToFileURL(preload).href);
  }
  const transport = new StdioClientTransport({ command: process.execPath, args, cwd: directory, env, stderr: "pipe" });
  transport.stderr?.on("data", () => {});
  const client = new Client({ name: "output-location-test", version: "1.0.0" });
  t.after(async () => {
    try { await client.close(); }
    finally {
      assert.ok(resolve(directory).startsWith(resolve(tmpdir()) + sep));
      assert.ok(basename(directory).startsWith("m4tic-output-"));
      rmSync(directory, { recursive: true, force: true });
    }
  });
  await client.connect(transport);
  return {
    directory,
    async render(outputPath?: string) {
      return CallToolResultSchema.parse(await client.callTool({ name: "render_preview", arguments: {
        specs: [{ component: "MetricCard", props: { label: "Output location test", value: 1 } }],
        brandId: "__output_location_default__", ...(outputPath === undefined ? {} : { outputPath }),
      } }));
    },
  };
}

function assertSaved(result: ReturnType<typeof CallToolResultSchema.parse>, expectedPath: string) {
  assert.ok(!result.isError);
  assert.deepEqual(result.content, [{ type: "text", text: `Success: Dashboard rendered and saved to ${expectedPath}` }]);
  assert.match(readFileSync(expectedPath, "utf-8"), /Output location test/u);
}

test("output environment directory takes precedence over cwd and returns the absolute file path", async (t) => {
  const session = await outputSession(t, { env: (directory) => ({ DASHBOARD_KIT_OUTPUT_DIR: join(directory, "configured", "previews") }) });
  assertSaved(await session.render(), join(session.directory, "configured", "previews", "dashboard-preview.html"));
  assert.equal(existsSync(join(session.directory, "output")), false);
});

test("a relative output environment directory resolves from cwd", async (t) => {
  const session = await outputSession(t, { env: () => ({ DASHBOARD_KIT_OUTPUT_DIR: "configured/previews" }) });
  assertSaved(await session.render(), join(session.directory, "configured", "previews", "dashboard-preview.html"));
});

for (const deny of ["mkdirSync", "writeFileSync"] as const) {
  test(`unwritable cwd output (${deny}) falls back to tmpdir and returns its absolute path`, async (t) => {
    const session = await outputSession(t, { deny });
    assertSaved(await session.render(), join(session.directory, "os-temp", "dashboard-kit", "output", "dashboard-preview.html"));
  });
}

test("an explicit absolute outputPath overrides the environment and creates parent directories", async (t) => {
  const session = await outputSession(t, { env: (directory) => ({ DASHBOARD_KIT_OUTPUT_DIR: join(directory, "unused-env") }) });
  const path = join(session.directory, "custom", "nested", "exact-name.html");
  assertSaved(await session.render(path), path);
  assert.equal(existsSync(join(session.directory, "unused-env")), false);
  assert.equal(existsSync(join(session.directory, "output")), false);
});

test("an explicit relative outputPath is written exactly relative to cwd", async (t) => {
  const session = await outputSession(t);
  assertSaved(await session.render("custom/nested/exact-name.html"), join(session.directory, "custom", "nested", "exact-name.html"));
});

test("explicit outputPath failures return a concise error without falling back or leaking HTML", async (t) => {
  const session = await outputSession(t, { env: (directory) => ({ DASHBOARD_KIT_OUTPUT_DIR: join(directory, "unused-env") }) });
  writeFileSync(join(session.directory, "blocked"), "A file cannot be an output directory.");
  const result = await session.render("blocked/nested/preview.html");
  assert.equal(result.isError, true);
  assert.equal(result.content.length, 1);
  const content = result.content[0];
  assert.ok(content.type === "text");
  assert.match(content.text, /^Error: /u);
  assert.ok(content.text.length <= 507);
  assert.doesNotMatch(content.text, /<!doctype|<html|\n\s+at /iu);
  assert.equal(existsSync(join(session.directory, "unused-env")), false);
  assert.equal(existsSync(join(session.directory, "os-temp", "dashboard-kit")), false);
});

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
