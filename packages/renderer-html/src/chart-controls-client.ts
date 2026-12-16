import { dkRenderChartSvg } from "./chart-controls-svg.js";
import { dkIsCartesian } from "./chart-cartesian-types.js";
import { dkResolveCartesian } from "./chart-cartesian-data.js";
import { dkCartesianBands } from "./chart-cartesian-bands.js";
import { dkCartesianScale } from "./chart-cartesian-scales.js";
import { dkRenderCartesianSvg } from "./chart-cartesian-svg.js";

const controller = String.raw`
(() => {
  if (typeof document === "undefined") return;
  const payload = document.getElementById("dk-datasets");
  if (!payload) return;
  const datasets = JSON.parse(payload.textContent).datasets;
  document.querySelectorAll("[data-dk-controls-chart]").forEach((root) => {
    if (root.dataset.dkControlsReady) return;
    root.dataset.dkControlsReady = "true";
    const config = JSON.parse(root.dataset.dkConfig);
    const panel = root.querySelector("[data-dk-controls]");
    const canvas = root.querySelector("[data-dk-chart-canvas]");
    const legend = root.querySelector("[data-dk-controls-legend]");
    const selects = Object.fromEntries(Array.from(panel.querySelectorAll("select[data-dk-control]"))
      .map((select) => [select.dataset.dkControl, select]));
    const hidden = new Set();
    function rebuildLegend() {
      const list = document.createElement("ul");
      list.className = "dk-chart-legend";
      list.setAttribute("aria-label", "Chart series");
      canvas.querySelectorAll("g[data-dk-series]").forEach((group) => {
        const index = group.dataset.dkSeriesIndex;
        const button = document.createElement("button");
        button.type = "button";
        button.className = "dk-legend-toggle";
        button.dataset.dkToggleSeries = group.dataset.dkSeries;
        button.dataset.dkToggleIndex = index;
        button.setAttribute("aria-pressed", String(!hidden.has(index)));
        group.toggleAttribute("hidden", hidden.has(index));
        const swatch = document.createElement("span");
        swatch.className = "dk-chart-legend-swatch dk-chart-series-" + (Number(index) % 8);
        swatch.setAttribute("aria-hidden", "true");
        const label = document.createElement("span");
        label.className = "dk-chart-legend-label";
        label.textContent = group.dataset.dkSeries;
        button.append(swatch, label);
        const item = document.createElement("li");
        item.className = "dk-chart-legend-item";
        item.append(button);
        list.append(item);
      });
      legend.replaceChildren(list);
    }
    function render() {
      try {
        canvas.innerHTML = dkRenderChartSvg(config, datasets);
        rebuildLegend();
      } catch (error) {
        const message = document.createElement("p");
        message.className = "dk-chart-too-many";
        message.setAttribute("role", "status");
        message.textContent = error instanceof Error ? error.message : "Unable to render chart.";
        canvas.replaceChildren(message);
        legend.replaceChildren();
      }
    }
    function options(select, names, preferred, none = false) {
      select.replaceChildren();
      if (none) {
        const option = document.createElement("option");
        option.value = ""; option.textContent = "None"; select.append(option);
      }
      names.forEach((name) => {
        const option = document.createElement("option");
        option.value = name; option.textContent = name; select.append(option);
      });
      select.value = names.includes(preferred) ? preferred : none ? "" : (names[0] ?? "");
    }
    panel.addEventListener("change", (event) => {
      const key = event.target.dataset.dkControl;
      if (!key) return;
      if (key === "dataset" || key === "seriesBy") hidden.clear();
      if (key === "dataset") {
        config.dataRef = selects.dataset.value;
        const columns = datasets[config.dataRef].columns;
        options(selects.x, columns.map((column) => column.name), config.x);
        options(selects.y, columns.filter((column) => column.type === "number").map((column) => column.name), config.y);
        options(selects.seriesBy, columns.map((column) => column.name), config.seriesBy ?? "", true);
      }
      ["type", "x", "y", "seriesBy", "aggregate"].forEach((name) => { config[name] = selects[name].value; });
      config.seriesBy = config.seriesBy || undefined;
      render();
    });
    // Delegation keeps newly generated legend buttons wired without duplicate handlers.
    legend.addEventListener("click", (event) => {
      const button = event.target.closest("[data-dk-toggle-series]");
      if (!button || !legend.contains(button)) return;
      const index = button.dataset.dkToggleIndex;
      const visible = button.getAttribute("aria-pressed") !== "true";
      if (visible) hidden.delete(index); else hidden.add(index);
      button.setAttribute("aria-pressed", String(visible));
      canvas.querySelectorAll("g[data-dk-series]").forEach((group) => {
        if (group.dataset.dkSeriesIndex === index) group.toggleAttribute("hidden", !visible);
      });
    });
  });
})();
`;

export function chartControlsClientScript(extended = false): string {
  if (!extended) return `${dkRenderChartSvg.toString()}\n${controller}`;
  const enhanced = controller.replace(
    'options(selects.seriesBy, columns.map((column) => column.name), config.seriesBy ?? "", true);',
    'if (selects.y2) options(selects.y2, columns.filter((column) => column.type === "number").map((column) => column.name), config.y2);\n        options(selects.seriesBy, columns.map((column) => column.name), config.seriesBy ?? "", true);',
  ).replace('["type", "x", "y", "seriesBy", "aggregate"].forEach',
    '["type", "x", "y", "seriesBy", "aggregate", "y2"].filter((name) => selects[name]).forEach');
  return `var dkRenderLegacyChartSvg = ${dkRenderChartSvg.toString()};\n` +
    [dkIsCartesian, dkResolveCartesian, dkCartesianBands, dkCartesianScale, dkRenderCartesianSvg].map((fn) => fn.toString()).join("\n") +
    `\nfunction dkRenderChartSvg(config, datasets) { return dkIsCartesian(config) ? dkRenderCartesianSvg(config, datasets) : dkRenderLegacyChartSvg(config, datasets); }\n${enhanced}`;
}
