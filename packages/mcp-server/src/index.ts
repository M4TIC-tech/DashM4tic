#!/usr/bin/env node
import { contracts, validateSpec } from "@m4tic/core";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { zodToJsonSchema } from "./json-schema.js";
import { loadBrandById } from "./resources.js";
import { inspectDataset } from "./datasets.js";
import { savePreview } from "./preview.js";

function jsonResult(value: unknown): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(value) }] };
}

function errorResult(error: unknown): CallToolResult {
  const message = error instanceof Error ? error.message : "Unable to complete the request.";
  return { isError: true, content: [{ type: "text", text: `Error: ${message.replace(/[\r\n]+/gu, " ").slice(0, 500)}` }] };
}

const server = new McpServer({ name: "dashboard-kit", version: "0.1.3" });

server.registerTool(
  "list_components",
  { description: "List available dashboard components.", inputSchema: {} },
  () =>
    jsonResult(
      contracts.map(({ name, description, tokenBudget }) => ({
        name,
        description,
        tokenBudget,
      })),
    ),
);

server.registerTool(
  "get_contract",
  {
    description: "Get a component's schema, example, token budget, and brand dependencies.",
    inputSchema: { name: z.string() },
  },
  ({ name }) => {
    const contract = contracts.find((entry) => entry.name === name);

    if (!contract) {
      return {
        isError: true,
        content: [{ type: "text", text: `Unknown component: ${name}` }],
      };
    }

    return jsonResult({
      schema: zodToJsonSchema(contract.spec),
      example: contract.example,
      tokenBudget: contract.tokenBudget,
      brandDeps: contract.brandDeps,
    });
  },
);

server.registerTool(
  "validate_spec",
  {
    description: "Validate component specs against their contracts for a brand. Optional mode: \"light\" | \"dark\"; brand files take precedence.",
    inputSchema: { specs: z.array(z.unknown()), brandId: z.string(), mode: z.enum(["light", "dark"]).optional() },
  },
  ({ specs, brandId, mode }) => jsonResult(validateSpec(specs, loadBrandById(brandId, mode))),
);

server.registerTool(
  "inspect_dataset",
  {
    description: "Inspect a local JSON, CSV, or XLSX dataset. Paths are relative to the MCP working directory. Returns a reusable dataRef, columns/types, row count, and only the first 3 sample rows. Optional sheet selects an XLSX worksheet; otherwise the first non-empty worksheet is used.",
    inputSchema: { path: z.string().min(1), sheet: z.string().min(1).optional() },
  },
  ({ path, sheet }) => {
    try { return jsonResult(inspectDataset(path, sheet)); }
    catch (error) { return errorResult(error); }
  },
);

server.registerTool(
  "render_preview",
  {
    description: "Render a dashboard using named datasets or JSON/CSV/XLSX file references. Returns only the absolute saved-file path, never HTML. Optional outputPath writes exactly to that absolute or cwd-relative file path. Otherwise uses DASHBOARD_KIT_OUTPUT_DIR, cwd/output if writable, then the OS temp dashboard-kit/output directory. If cwd is not writable, setting DASHBOARD_KIT_OUTPUT_DIR or passing outputPath is recommended. Optional mode: \"light\" | \"dark\"; brand files take precedence.",
    inputSchema: { specs: z.array(z.unknown()), brandId: z.string(), mode: z.enum(["light", "dark"]).optional(), outputPath: z.string().min(1).optional() },
  },
  ({ specs, brandId, mode, outputPath }) => {
    try {
      const path = savePreview(specs, loadBrandById(brandId, mode), outputPath);
      return { content: [{ type: "text", text: `Success: Dashboard rendered and saved to ${path}` }] };
    } catch (error) { return errorResult(error); }
  },
);

await server.connect(new StdioServerTransport());
