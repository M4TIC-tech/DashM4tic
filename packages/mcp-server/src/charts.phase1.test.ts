import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, rmdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";

test("compiled MCP renders new controls with parity and returns concise resolution errors", async () => {
  const dir = mkdtempSync(join(tmpdir(), "m4tic-phase1-"));
  const source = join(dir, "sales.json"), output = join(dir, "preview.html");
  writeFileSync(source, JSON.stringify([{ x: 1, y: 10, profit: 2 }, { x: 2, y: 15, profit: 3 }]));
  const transport = new StdioClientTransport({ command: process.execPath,
    args: [fileURLToPath(new URL("../dist/index.js", import.meta.url))], cwd: dir, stderr: "pipe" });
  transport.stderr?.on("data", () => {});
  const client = new Client({ name: "phase1-regression", version: "1.0.0" });
  try {
    await client.connect(transport);
    async function call(props: Record<string, unknown>) {
      return CallToolResultSchema.parse(await client.callTool({ name: "render_preview", arguments: {
        brandId: "default", mode: "dark", outputPath: output,
        specs: [{ component: "ChartCard", props: { dataRef: source, x: "x", y: "y", ...props } }],
      } }));
    }
    const result = await call({ type: "area", controls: true });
    assert.ok(!result.isError && result.content[0].type === "text");
    assert.equal(result.content[0].text, `Success: Dashboard rendered and saved to ${output}`);
    const html = readFileSync(output, "utf-8");
    assert.match(html, /--brand-color-background:#09090B;/u);
    const raw = html.match(/data-dk-config="([^"]*)"/u)![1].replace(/&quot;/gu, '"').replace(/&amp;/gu, "&").replace(/&lt;/gu, "<").replace(/&gt;/gu, ">");
    const config = JSON.parse(raw), datasets = JSON.parse(html.match(/id="dk-datasets">([\s\S]*?)<\/script>/u)![1]).datasets;
    const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gu)].find((match) => match[1].includes("function dkRenderChartSvg"))![1];
    const vm: Record<string, unknown> = {}; runInNewContext(script, vm);
    const draw = vm.dkRenderChartSvg as (config: unknown, datasets: unknown) => string;
    assert.equal(draw(config, datasets), html.match(/data-dk-chart-canvas>([\s\S]*?)<\/div>/u)![1]);
    for (const props of [{ type: "combo", y2: "absent" }, { type: "scatter", x: "absent" }, { type: "bubble", sizeKey: "absent" }]) {
      const failed = await call(props);
      assert.ok(failed.isError && failed.content[0].type === "text");
      assert.match(failed.content[0].text, /^Error: /u);
      assert.ok(failed.content[0].text.length < 300);
      assert.doesNotMatch(failed.content[0].text, /\n|at .*\.js/u);
      assert.equal(readFileSync(output, "utf-8"), html, "resolution failures preserve the last successful preview");
    }
    const unsupported = await call({ type: "scatter", controls: true });
    assert.ok(unsupported.isError && unsupported.content[0].type === "text");
    assert.match(unsupported.content[0].text, /controls are not supported for scatter\/bubble in this release/u);
  } finally {
    await client.close(); rmSync(source, { force: true }); rmSync(output, { force: true }); rmdirSync(dir);
  }
});
