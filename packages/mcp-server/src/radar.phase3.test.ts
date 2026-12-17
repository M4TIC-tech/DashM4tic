import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";

test("compiled MCP lists/exposes RadarChart and saves nested light/dark previews from any cwd", async () => {
  const dir = mkdtempSync(join(tmpdir(), "m4tic-radar-")), outputPath = join(dir, "preview.html");
  const transport = new StdioClientTransport({ command: process.execPath,
    args: [fileURLToPath(new URL("../dist/index.js", import.meta.url))], cwd: dir, stderr: "pipe" });
  transport.stderr?.on("data", () => {});
  const client = new Client({ name: "phase3-radar-regression", version: "1.0.0" });
  const call = async (name: string, args: Record<string, unknown>) => {
    const result = CallToolResultSchema.parse(await client.callTool({ name, arguments: args }));
    assert.equal(result.content[0].type, "text");
    if (result.content[0].type !== "text") throw new Error("Missing text response");
    return { result, text: result.content[0].text };
  };
  try {
    await client.connect(transport);
    const listed = await call("list_components", {});
    const component = JSON.parse(listed.text).find((entry: { name: string }) => entry.name === "RadarChart");
    assert.ok(component); assert.match(component.description, /3-8 axes, 1-6 series/u);
    const contract = JSON.parse((await call("get_contract", { name: "RadarChart" })).text);
    assert.ok(contract.schema.properties.props.properties.axes);
    assert.equal(contract.example.component, "RadarChart");
    assert.equal(contract.tokenBudget, component.tokenBudget);
    for (const [mode, bg] of [["light", "#F7F7F9"], ["dark", "#09090B"]]) {
      const args = { brandId: "default", mode, outputPath, specs: [{ component: "DashboardGrid", props: {
        children: [{ span: 8, spec: contract.example }],
      } }] };
      assert.equal(JSON.parse((await call("validate_spec", args)).text).ok, true);
      const preview = await call("render_preview", args);
      assert.ok(!preview.result.isError);
      assert.equal(preview.text, `Success: Dashboard rendered and saved to ${outputPath}`);
      const html = readFileSync(outputPath, "utf-8");
      assert.ok(html.includes(`--brand-color-background:${bg};`));
      assert.match(html, /class="dk-radar"/u);
      assert.equal((html.match(/role="img"/gu) ?? []).length, 1);
      assert.equal((html.match(/<script>/gu) ?? []).length, 1);
    }
    const lastPreview = readFileSync(outputPath, "utf-8");
    const invalid = await call("render_preview", { brandId: "default", outputPath, specs: [{ component: "RadarChart", props: {
      axes: ["A", "B", "C", "D"], series: [{ name: "One", values: [1, 2, 3] }],
    } }] });
    assert.ok(invalid.result.isError); assert.match(invalid.text, /values must match 4 axes/u);
    assert.ok(invalid.text.length < 500); assert.equal(readFileSync(outputPath, "utf-8"), lastPreview);
  } finally {
    await client.close(); rmSync(outputPath, { force: true }); rmdirSync(dir);
  }
});
