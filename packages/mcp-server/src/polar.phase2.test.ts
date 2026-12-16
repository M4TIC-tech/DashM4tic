import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";

test("compiled MCP exposes new polar contracts and renders nested SVG without returning HTML", async () => {
  const dir = mkdtempSync(join(tmpdir(), "m4tic-polar-")), outputPath = join(dir, "preview.html");
  const transport = new StdioClientTransport({ command: process.execPath,
    args: [fileURLToPath(new URL("../dist/index.js", import.meta.url))], cwd: dir, stderr: "pipe" });
  transport.stderr?.on("data", () => {});
  const client = new Client({ name: "phase2-polar-regression", version: "1.0.0" });
  try {
    await client.connect(transport);
    const listed = CallToolResultSchema.parse(await client.callTool({ name: "list_components", arguments: {} }));
    assert.equal(listed.content[0].type, "text");
    if (listed.content[0].type !== "text") throw new Error("Missing component metadata");
    const names = JSON.parse(listed.content[0].text).map((entry: { name: string }) => entry.name);
    for (const name of ["MultiRingDonut", "GaugeChart", "RadialProgress"]) {
      assert.ok(names.includes(name));
      const result = CallToolResultSchema.parse(await client.callTool({ name: "get_contract", arguments: { name } }));
      assert.ok(!result.isError && result.content[0].type === "text");
      assert.ok(JSON.parse(result.content[0].text).schema.properties.props);
    }
    const data = [{ label: "A", value: 60 }, { label: "B", value: 40 }];
    const children = [
      { component: "DonutChart", props: { data } }, { component: "DonutChart", props: { data, variant: "pie" } },
      { component: "MultiRingDonut", props: { rings: [{ label: "Current", segments: data }] } },
      { component: "GaugeChart", props: { value: 83, max: 100, unit: "%" } },
      { component: "RadialProgress", props: { value: 75 } },
    ].map((spec) => ({ span: 4, spec }));
    const args = { brandId: "default", mode: "dark", outputPath, specs: [{ component: "DashboardGrid", props: { children } }] };
    const validation = CallToolResultSchema.parse(await client.callTool({ name: "validate_spec", arguments: args }));
    assert.ok(validation.content[0].type === "text" && JSON.parse(validation.content[0].text).ok);
    const result = CallToolResultSchema.parse(await client.callTool({ name: "render_preview", arguments: args }));
    assert.ok(!result.isError && result.content[0].type === "text");
    assert.equal(result.content[0].text, `Success: Dashboard rendered and saved to ${outputPath}`);
    const html = readFileSync(outputPath, "utf-8");
    assert.match(html, /--brand-color-background:#09090B;/u);
    assert.equal((html.match(/<svg\b/gu) ?? []).length, 5);
    assert.equal((html.match(/role="img"/gu) ?? []).length, 5);
    assert.equal((html.match(/<script>/gu) ?? []).length, 1);
    for (const component of ["GaugeChart", "RadialProgress"]) {
      const invalid = CallToolResultSchema.parse(await client.callTool({ name: "render_preview", arguments: { ...args,
        specs: [{ component, props: { value: 101, max: 100 } }],
      } }));
      assert.ok(invalid.isError && invalid.content[0].type === "text");
      assert.match(invalid.content[0].text, /between/u);
      assert.ok(invalid.content[0].text.length < 500);
      assert.equal(readFileSync(outputPath, "utf-8"), html);
    }
  } finally {
    await client.close(); rmSync(outputPath, { force: true }); rmdirSync(dir);
  }
});
