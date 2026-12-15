import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { validateSpec, type BrandConfig } from "@m4tic/core";
import { renderShell } from "@m4tic/renderer-html";
import { resolveDataset } from "./datasets.js";
import { loadFixtures } from "./resources.js";

function writePreview(path: string, html: string): string {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, html, "utf-8");
  return path;
}

/** Explicit destinations win; automatic output falls back when the client's cwd is unwritable. */
export function savePreview(specs: unknown[], brand: BrandConfig, outputPath?: string): string {
  const validation = validateSpec(specs, brand);
  if (!validation.ok) throw new Error(`Invalid dashboard spec: ${validation.errors.join("; ")}`);
  const fixtures: Record<string, unknown[]> = Object.assign(Object.create(null), loadFixtures());
  const refs = new Set<string>();
  function visit(spec: unknown): void {
    if (typeof spec !== "object" || spec === null || !("props" in spec) ||
        typeof spec.props !== "object" || spec.props === null) return;
    const props = spec.props;
    const component = "component" in spec ? spec.component : undefined;
    if ((component === "DataTable" || component === "ChartCard") && "dataRef" in props) {
      if (typeof props.dataRef === "string") refs.add(props.dataRef);
      else if (component === "ChartCard" && Array.isArray(props.dataRef)) {
        for (const ref of props.dataRef) if (typeof ref === "string") refs.add(ref);
      }
    }
    if (component === "DashboardGrid" && "children" in props && Array.isArray(props.children)) {
      for (const child of props.children) visit(child.spec);
    }
  }
  specs.forEach(visit);
  for (const ref of refs) fixtures[ref] = resolveDataset(ref, fixtures);
  const html = renderShell(specs, brand, fixtures);
  if (outputPath !== undefined) return writePreview(resolve(outputPath), html);
  const configuredDirectory = process.env.DASHBOARD_KIT_OUTPUT_DIR;
  if (configuredDirectory) {
    return writePreview(resolve(configuredDirectory, "dashboard-preview.html"), html);
  }
  try {
    // An actual write verifies Windows permissions, including an existing read-only file.
    return writePreview(resolve(process.cwd(), "output", "dashboard-preview.html"), html);
  } catch {
    return writePreview(join(tmpdir(), "dashboard-kit", "output", "dashboard-preview.html"), html);
  }
}
