import { inferDatasetColumns } from "@m4tic/core";
import type { SeriesChartProps } from "./chart-series.js";
import { escapeHtml } from "./html.js";
import { interactiveLegend } from "./chart-interactive.js";
import type { ControlColumn, ControlDatasets } from "./chart-controls-svg.js";
import { dkIsCartesian, type CartesianConfig } from "./chart-cartesian-types.js";
import { applyCartesianModifiers, controlChartTypes, renderResolvedControlSvg } from "./chart-cartesian.js";

export function safeControlJson(value: unknown): string {
  return JSON.stringify(value).replace(/[<>&\u2028\u2029]/gu, (character) =>
    ({ "<": "\\u003c", ">": "\\u003e", "&": "\\u0026", "\u2028": "\\u2028", "\u2029": "\\u2029" } as Record<string, string>)[character]);
}

/** One deduplicated, byte-budgeted bundle per document, before rendering or writing any HTML. */
export function prepareControlDatasets(specs: unknown[], fixtures: Record<string, unknown[]>) {
  const refs = new Set<string>();
  let extended = false;
  function visit(spec: unknown): void {
    if (typeof spec !== "object" || spec === null || !("props" in spec) ||
        typeof spec.props !== "object" || spec.props === null) return;
    const props = spec.props;
    if ("component" in spec && spec.component === "ChartCard" && "controls" in props && props.controls === true &&
        "x" in props && typeof props.x === "string" && "y" in props && typeof props.y === "string" && "dataRef" in props) {
      for (const ref of Array.isArray(props.dataRef) ? props.dataRef : [props.dataRef]) if (typeof ref === "string") refs.add(ref);
      extended ||= dkIsCartesian({
        type: "type" in props && typeof props.type === "string" ? props.type : undefined,
        stacked: "stacked" in props && props.stacked === true,
        normalized: "normalized" in props && props.normalized === true,
        orientation: "orientation" in props && typeof props.orientation === "string" ? props.orientation : undefined,
      });
    }
    if ("component" in spec && spec.component === "DashboardGrid" && "children" in props && Array.isArray(props.children)) {
      for (const child of props.children) visit(child.spec);
    }
  }
  specs.forEach(visit);
  if (refs.size === 0) return undefined;
  const datasets: ControlDatasets = Object.create(null);
  for (const ref of refs) {
    if (!Object.hasOwn(fixtures, ref) || !Array.isArray(fixtures[ref])) throw new Error(`Dataset not resolved for controls: ${ref}`);
    const rows = fixtures[ref];
    if (rows.some((row) => row === null || typeof row !== "object" || Array.isArray(row))) throw new Error(`Dataset must contain flat records: ${ref}`);
    datasets[ref] = {
      columns: inferDatasetColumns(rows as Record<string, unknown>[]).map(({ name, type }): ControlColumn =>
        ({ name, type: type === "number" || type === "string" || type === "date" ? type : "mixed" })),
      rows: rows as Record<string, unknown>[],
    };
  }
  const json = safeControlJson({ datasets });
  const bytes = new TextEncoder().encode(json).byteLength;
  if (bytes > 2 * 1024 * 1024) {
    throw new Error(`dataset too large for interactive controls (${Number((bytes / 1024 / 1024).toFixed(6))} MiB > 2 MiB); reduce rows or use non-interactive charts`);
  }
  // Dates and other JSON values are identical on the server and in the browser.
  return { json, datasets: JSON.parse(json).datasets as ControlDatasets, extended };
}

export function renderControlsChart(props: SeriesChartProps, datasets: ControlDatasets, instance = 0): string {
  const refs = [...new Set(Array.isArray(props.dataRef) ? props.dataRef : [props.dataRef])];
  const config: CartesianConfig = {
    dataRef: refs[0], type: props.type, x: props.x, y: props.y, seriesBy: props.seriesBy,
    aggregate: props.aggregate, format: props.format, title: props.title, height: props.height, showLabels: props.showLabels,
  };
  applyCartesianModifiers(config, props);
  const svg = renderResolvedControlSvg(config, datasets);
  const columns = datasets[config.dataRef].columns;
  const names = [...svg.matchAll(/<g class="dk-chart-series-\d+" data-dk-series="([^"]*)"/gu)]
    .map((match) => match[1].replace(/&(amp|quot|lt|gt);/gu, (_, entity: string) =>
      ({ amp: "&", quot: '"', lt: "<", gt: ">" } as Record<string, string>)[entity]));
  function select(key: string, label: string, values: string[], selected: string, none = false): string {
    const id = escapeHtml(`dk-controls-${instance}-${key}`);
    return `<label>${escapeHtml(label)}<select data-dk-control="${escapeHtml(key)}" id="${id}" name="${id}" autocomplete="off">${none ? `<option value=""${selected === "" ? " selected" : ""}>None</option>` : ""}${values.map((value) =>
      `<option value="${escapeHtml(value)}"${value === selected ? " selected" : ""}>${escapeHtml(value)}</option>`,
    ).join("")}</select></label>`;
  }
  const panel = `<div class="dk-controls" data-dk-controls>${refs.length > 1 ? select("dataset", "Dataset", refs, refs[0]) : ""}` +
    select("type", "Chart type", controlChartTypes(config), config.type) +
    select("x", "X", columns.map((column) => column.name), config.x) +
    select("y", "Y", columns.filter((column) => column.type === "number").map((column) => column.name), config.y) +
    (config.y2 === undefined ? "" : select("y2", "Line Y", columns.filter((column) => column.type === "number").map((column) => column.name), config.y2)) +
    select("seriesBy", "Series", columns.map((column) => column.name), config.seriesBy ?? "", true) +
    select("aggregate", "Aggregate", ["sum", "avg", "count", "min", "max"], config.aggregate ?? "sum") + `</div>`;
  const title = props.title === undefined ? "" : `<div class="dk-chart-title">${escapeHtml(props.title)}</div>`;
  return `<div class="dk-card dk-chart" data-dk-chart-interactive data-dk-controls-chart data-dk-config="${escapeHtml(safeControlJson(config))}" style="--dk-chart-height: ${escapeHtml(props.height)}px;">${title}${panel}<div class="dk-chart-body"><div class="dk-chart-scroll" data-dk-chart-canvas>${svg}</div></div><div data-dk-controls-legend>${interactiveLegend(names)}</div></div>`;
}
