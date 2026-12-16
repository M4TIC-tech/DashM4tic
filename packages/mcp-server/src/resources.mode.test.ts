import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, rmdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { loadBrandById } from "./resources.js";

const missingBrand = "__mode_test_without_brand_file__";

test("missing brand files still default to the complete light theme", () => {
  const brand = loadBrandById(missingBrand);
  assert.equal(brand.mode, "light");
  assert.equal(brand.id, missingBrand);
  assert.equal(brand.colors?.background, "#F7F7F9");
  assert.equal(brand.colors?.surface, "#FFFFFF");
});

test("requested dark mode selects the coherent dark base rather than relabeling light colors", () => {
  const brand = loadBrandById(missingBrand, "dark");
  assert.equal(brand.mode, "dark");
  assert.equal(brand.id, missingBrand);
  assert.equal(brand.colors?.background, "#09090B");
  assert.equal(brand.colors?.surface, "#111115");
  assert.equal(brand.colors?.text, "#F7F7F9");
  assert.equal(brand.colors?.border, "#2A2A31");
  assert.equal(brand.colors?.accent, "#8B5CF6");
});

test("explicit light mode retains the light fallback", () => {
  assert.equal(loadBrandById(missingBrand, "light").colors?.text, "#09090B");
});

test("default brand inherits the Phase 0 palette and typography in both modes", () => {
  const dark = loadBrandById("default", "dark");
  const light = loadBrandById("default", "light");
  assert.equal(dark.colors?.background, "#09090B");
  assert.equal(light.colors?.background, "#F7F7F9");
  assert.equal(dark.colors?.hover, "#1E1E24");
  assert.equal(light.colors?.hover, "#EEEEF3");
  for (const brand of [dark, light]) {
    assert.equal(brand.id, "default");
    assert.equal(brand.colors?.accent, "#8B5CF6");
    assert.equal(brand.fonts?.heading, "'Xolonium', 'Exo 2', system-ui, -apple-system, 'Segoe UI', sans-serif");
    assert.equal(brand.fonts?.body, "'Exo 2', system-ui, -apple-system, 'Segoe UI', sans-serif");
  }
});

test("brand file mode and path-based defaults win over the requested mode", () => {
  const directory = mkdtempSync(join(tmpdir(), "m4tic-mode-"));
  const path = join(directory, "custom.json");
  try {
    writeFileSync(path, JSON.stringify({ id: "custom", mode: "light", colors: { accent: "#123456" } }));
    const light = loadBrandById(path, "dark");
    assert.equal(light.mode, "light");
    assert.equal(light.colors?.accent, "#123456");
    assert.equal(light.colors?.background, "#F7F7F9");
    writeFileSync(path, JSON.stringify({ id: "custom", mode: "dark" }));
    assert.equal(loadBrandById(path, "light").colors?.surface, "#111115");
    writeFileSync(path, JSON.stringify({ id: "custom" }));
    assert.equal(loadBrandById(path, "dark").mode, "light");
  } finally {
    rmSync(path, { force: true });
    rmdirSync(directory);
  }
});

test("present invalid brand files still report an error", () => {
  const directory = mkdtempSync(join(tmpdir(), "m4tic-mode-"));
  const path = join(directory, "invalid.json");
  try {
    writeFileSync(path, JSON.stringify({ id: "invalid", mode: "sepia" }));
    assert.throws(() => loadBrandById(path, "dark"), /Invalid brand config/u);
  } finally {
    rmSync(path, { force: true });
    rmdirSync(directory);
  }
});

test("compiled MCP dashboard tools expose optional mode and render dark without a brand file", async (t) => {
  const directory = mkdtempSync(join(tmpdir(), "m4tic-mode-preview-"));
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL("../dist/index.js", import.meta.url))],
    cwd: directory,
    stderr: "pipe",
  });
  transport.stderr?.on("data", () => {});
  const client = new Client({ name: "mode-regression-test", version: "1.0.0" });
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    assert.equal(tools.length, 5);
    for (const name of ["validate_spec", "render_preview"]) {
      const tool = tools.find((entry) => entry.name === name);
      assert.ok(tool);
      assert.deepEqual(Object.keys(tool.inputSchema.properties ?? {}),
        name === "render_preview" ? ["specs", "brandId", "mode", "outputPath"] : ["specs", "brandId", "mode"]);
      if (name === "render_preview") {
        assert.equal((tool.inputSchema.properties?.outputPath as { type: string }).type, "string");
      }
      assert.deepEqual(tool.inputSchema.required, ["specs", "brandId"]);
      const mode = tool.inputSchema.properties?.mode as { enum: string[] };
      assert.deepEqual(mode.enum, ["light", "dark"]);
      assert.match(tool.description ?? "", /Optional mode: "light" \| "dark"/u);
    }
    const args = {
      brandId: missingBrand, mode: "dark",
      specs: [{ component: "MetricCard", props: { label: "Dark from spec", value: 1 } }],
    };
    const validation = CallToolResultSchema.parse(await client.callTool({ name: "validate_spec", arguments: args }));
    const validationText = validation.content.find((entry) => entry.type === "text");
    assert.ok(validationText?.type === "text");
    assert.equal(JSON.parse(validationText.text).ok, true);
    const result = CallToolResultSchema.parse(await client.callTool({ name: "render_preview", arguments: args }));
    assert.ok(!result.isError);
    const text = result.content.find((entry) => entry.type === "text");
    assert.ok(text?.type === "text");
    const previewPath = join(directory, "output", "dashboard-preview.html");
    assert.equal(text.text, `Success: Dashboard rendered and saved to ${previewPath}`);
    const html = readFileSync(previewPath, "utf-8");
    assert.match(html, /--brand-color-background:#09090B;/u);
    assert.match(html, /--brand-color-surface:#111115;/u);
    assert.match(html, /--brand-color-text:#F7F7F9;/u);
    assert.match(html, /Dark from spec/u);
    await t.test("render_preview with default/dark emits the Phase 0 palette from shipped base JSON", async () => {
      // The isolated cwd and repository have no default brand file, so this exercises fallback.
      assert.equal(existsSync(join(directory, "default.json")), false);
      const request = { ...args, brandId: "default", mode: "dark" };
      const response = CallToolResultSchema.parse(await client.callTool({ name: "render_preview", arguments: request }));
      assert.ok(!response.isError);
      const message = response.content.find((entry) => entry.type === "text");
      assert.ok(message?.type === "text");
      assert.equal(message.text, `Success: Dashboard rendered and saved to ${previewPath}`);
      const preview = readFileSync(previewPath, "utf-8");
      for (const declaration of ["--brand-color-background:#09090B;", "--brand-color-surface:#111115;",
        "--brand-color-text:#F7F7F9;", "--brand-color-border:#2A2A31;", "--brand-color-accent:#8B5CF6;"]) {
        assert.ok(preview.includes(declaration), declaration);
      }
      assert.doesNotMatch(preview, /--brand-color-background:#0f172a;/iu);
    });
    const legacy = CallToolResultSchema.parse(await client.callTool({ name: "render_preview", arguments: { brandId: missingBrand, specs: args.specs } }));
    const legacyText = legacy.content.find((entry) => entry.type === "text");
    assert.ok(legacyText?.type === "text");
    assert.equal(legacyText.text, `Success: Dashboard rendered and saved to ${previewPath}`);
    assert.match(readFileSync(previewPath, "utf-8"), /--brand-color-background:#F7F7F9;/u);
  } finally {
    await client.close();
    const output = join(directory, "output");
    rmSync(join(output, "dashboard-preview.html"), { force: true });
    if (existsSync(output)) rmdirSync(output);
    rmdirSync(directory);
  }
});
