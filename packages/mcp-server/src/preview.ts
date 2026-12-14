import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { validateSpec, type BrandConfig } from "@m4tic/core";
import { renderShell } from "@m4tic/renderer-html";
import { resolveDataset } from "./datasets.js";
import { loadFixtures } from "./resources.js";

/** Save beside the client's workspace, including when installed through npx. */
export function savePreview(specs: unknown[], brand: BrandConfig): string {
  const validation = validateSpec(specs, brand);
  if (!validation.ok) throw new Error(`Invalid dashboard spec: ${validation.errors.join("; ")}`);
  const fixtures: Record<string, unknown[]> = Object.assign(Object.create(null), loadFixtures());
  const refs = new Set<string>();
  function visit(spec: unknown): void {
    if (typeof spec !== "object" || spec === null || !("props" in spec) ||
        typeof spec.props !== "object" || spec.props === null) return;
    const props = spec.props;
    const component = "component" in spec ? spec.component : undefined;
    if ((component === "DataTable" || component === "ChartCard") &&
        "dataRef" in props && typeof props.dataRef === "string") refs.add(props.dataRef);
    if (component === "DashboardGrid" && "children" in props && Array.isArray(props.children)) {
      for (const child of props.children) visit(child.spec);
    }
  }
  specs.forEach(visit);
  for (const ref of refs) fixtures[ref] = resolveDataset(ref, fixtures);
  const html = renderShell(specs, brand, fixtures);
  const directory = resolve(process.cwd(), "output");
  const path = resolve(directory, "dashboard-preview.html");
  mkdirSync(directory, { recursive: true });
  writeFileSync(path, html, "utf-8");
  return path;
}
