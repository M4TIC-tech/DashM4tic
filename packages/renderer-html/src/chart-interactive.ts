import { escapeHtml } from "./html.js";

// User strings live only in escaped DOM attributes/text, never in executable JavaScript.
export const chartInteractionScript = String.raw`<script>
(() => {
  const root = document.currentScript.closest("[data-dk-chart-interactive]");
  if (!root || root.dataset.dkChartReady) return;
  root.dataset.dkChartReady = "true";
  const groups = Array.from(root.querySelectorAll("[data-dk-series]"));
  root.querySelectorAll("[data-dk-toggle-series]").forEach((button) => {
    button.addEventListener("click", () => {
      const visible = button.getAttribute("aria-pressed") !== "true";
      button.setAttribute("aria-pressed", String(visible));
      groups.filter((group) => group.dataset.dkSeriesIndex === button.dataset.dkToggleIndex)
        .forEach((group) => group.toggleAttribute("hidden", !visible));
    });
  });
  const types = Array.from(root.querySelectorAll("[data-dk-chart-type]"));
  const select = root.querySelector(".dk-chart-type-toggle");
  if (types.length > 1 && select) {
    select.addEventListener("change", () => {
      types.forEach((group) => group.toggleAttribute("hidden", group.dataset.dkChartType !== select.value));
    });
  }
})();
</script>`;

export function seriesGroup(name: string, index: number, content: string): string {
  return `<g data-dk-series="${escapeHtml(name)}" data-dk-series-index="${escapeHtml(index)}">${content}</g>`;
}

export function interactiveLegend(names: string[]): string {
  return `<ul class="dk-chart-legend" aria-label="Chart series">${names.map((name, index) =>
    `<li class="dk-chart-legend-item"><button type="button" class="dk-legend-toggle" data-dk-toggle-series="${escapeHtml(name)}" data-dk-toggle-index="${escapeHtml(index)}" aria-pressed="true"><span class="dk-chart-legend-swatch dk-chart-series-${escapeHtml(index % 8)}" aria-hidden="true"></span><span class="dk-chart-legend-label">${escapeHtml(name)}</span></button></li>`,
  ).join("")}</ul>`;
}

export function chartTypeToggle(type: "line" | "bar", instance = 0): string {
  const id = escapeHtml(`dk-chart-${instance}-type`);
  return `<label class="dk-chart-type-control">Chart type<select class="dk-chart-type-toggle" id="${id}" name="${id}" autocomplete="off"><option value="line"${type === "line" ? " selected" : ""}>Line</option><option value="bar"${type === "bar" ? " selected" : ""}>Bar</option></select></label>`;
}
