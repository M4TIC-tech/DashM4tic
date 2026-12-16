import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { renderShell } from "./shell.js";

const decode = (value: string) => value.replace(/&(amp|lt|gt|quot);/gu, (_, entity: string) =>
  ({ amp: "&", lt: "<", gt: ">", quot: '"' } as Record<string, string>)[entity]);
const camel = (key: string) => key.replace(/-([a-z])/gu, (_, letter: string) => letter.toUpperCase());
type ChangeEvent = { target: TestElement };

// Minimal DOM surface for the actual emitted controller, including delegated events and option rebuilding.
class TestElement {
  dataset: Record<string, string> = {};
  attrs = new Map<string, string>();
  children: TestElement[] = [];
  parent?: TestElement;
  listeners: Record<string, ((event: ChangeEvent) => void)[]> = {};
  value = ""; className = ""; textContent = ""; type = "";
  private html = "";
  constructor(readonly tag: string) {}
  setAttribute(key: string, value: string) {
    this.attrs.set(key, value);
    if (key.startsWith("data-")) this.dataset[camel(key.slice(5))] = value;
  }
  getAttribute(key: string) { return this.attrs.get(key) ?? null; }
  toggleAttribute(key: string, present: boolean) { if (present) this.attrs.set(key, ""); else this.attrs.delete(key); }
  append(...nodes: TestElement[]) { for (const node of nodes) { node.parent = this; this.children.push(node); } }
  replaceChildren(...nodes: TestElement[]) {
    this.children.forEach((node) => { node.parent = undefined; });
    this.children = []; this.html = ""; this.append(...nodes);
  }
  matches(selector: string): boolean {
    const match = selector.match(/^(\w+)?\[data-([\w-]+)\]$/u);
    return !!match && (!match[1] || match[1] === this.tag) && this.dataset[camel(match[2])] !== undefined;
  }
  querySelectorAll(selector: string): TestElement[] {
    return this.children.flatMap((node) => [...(node.matches(selector) ? [node] : []), ...node.querySelectorAll(selector)]);
  }
  querySelector(selector: string) { return this.querySelectorAll(selector)[0] ?? null; }
  closest(selector: string): TestElement | null { return this.matches(selector) ? this : this.parent?.closest(selector) ?? null; }
  contains(node: TestElement): boolean { return node === this || this.children.some((child) => child.contains(node)); }
  addEventListener(name: string, callback: (event: ChangeEvent) => void) { (this.listeners[name] ??= []).push(callback); }
  fire(name: string, target = this) { this.listeners[name]?.forEach((listener) => listener({ target })); }
  set innerHTML(html: string) {
    this.replaceChildren(); this.html = html;
    for (const match of html.matchAll(/<g\b([^>]*)>/gu)) {
      const group = new TestElement("g");
      for (const attr of match[1].matchAll(/([\w-]+)="([^"]*)"/gu)) group.setAttribute(attr[1], decode(attr[2]));
      if (group.dataset.dkSeries !== undefined) this.append(group);
    }
  }
  get innerHTML() { return this.html; }
}

function mount(other: Record<string, unknown>[] = [{ date: "2026-01-01", region: "East", sales: 100, units: 7 }], extras = {}) {
  const sales = [
    { date: "2026-01-01", country: "Germany", revenue: 20, units: 2 },
    { date: "2026-02-01", country: "Germany", revenue: 40, units: 4 },
    { date: "2026-01-01", country: "Japan", revenue: 30, units: 3 },
  ];
  const html = renderShell([{ component: "ChartCard", props: { type: "line", controls: true,
    dataRef: ["sales", "other"], x: "date", y: "revenue", seriesBy: "country", showLabels: false } }],
  { id: "test" }, { sales: sales.map((row) => ({ ...row, ...extras })), other });
  const json = html.match(/<script type="application\/json" id="dk-datasets">([\s\S]*?)<\/script>/u)?.[1];
  const config = html.match(/data-dk-config="([^"]*)"/u)?.[1];
  const svg = html.match(/data-dk-chart-canvas>([\s\S]*?)<\/div>/u)?.[1];
  const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gu)].map((match) => match[1]).find((code) => code.includes("function dkRenderChartSvg"));
  assert.ok(json && config && svg && script);
  const root = new TestElement("div"); root.dataset.dkControlsChart = ""; root.dataset.dkConfig = decode(config);
  const panel = new TestElement("div"); panel.dataset.dkControls = "";
  const canvas = new TestElement("div"); canvas.dataset.dkChartCanvas = ""; canvas.innerHTML = svg;
  const legend = new TestElement("div"); legend.dataset.dkControlsLegend = "";
  const selects: Record<string, TestElement> = {};
  const panelHtml = html.match(/data-dk-controls>([\s\S]*?)<\/div>/u)?.[1] ?? "";
  // Phase 0 adds id/name/autocomplete; the same select/options feed the existing behavior harness.
  for (const match of panelHtml.matchAll(/<select data-dk-control="([^"]+)"[^>]*>([\s\S]*?)<\/select>/gu)) {
    const select = new TestElement("select"); select.dataset.dkControl = match[1];
    for (const option of match[2].matchAll(/<option value="([^"]*)"( selected)?>([\s\S]*?)<\/option>/gu)) {
      const node = new TestElement("option"); node.value = decode(option[1]); node.textContent = decode(option[3]); select.append(node);
      if (option[2]) select.value = node.value;
    }
    selects[match[1]] = select; panel.append(select);
  }
  for (const match of html.matchAll(/<button\b([^>]*)>/gu)) {
    const button = new TestElement("button");
    for (const attr of match[1].matchAll(/([\w-]+)="([^"]*)"/gu)) button.setAttribute(attr[1], decode(attr[2]));
    if (button.dataset.dkToggleSeries !== undefined) legend.append(button);
  }
  root.append(panel, canvas, legend);
  const payload = new TestElement("script"); payload.textContent = json;
  const context = { document: { getElementById: () => payload, querySelectorAll: () => [root], createElement: (tag: string) => new TestElement(tag) } };
  runInNewContext(script, context);
  return { root, panel, canvas, legend, selects,
    change(key: string, value: string) { selects[key].value = value; panel.fire("change", selects[key]); },
    buttons: () => legend.querySelectorAll("[data-dk-toggle-series]"),
    groups: () => canvas.querySelectorAll("g[data-dk-series]"),
    repeat: () => runInNewContext(script, context),
  };
}

test("control changes rerender SVG and dataset changes rebuild compatible field choices", () => {
  const chart = mount();
  chart.change("type", "bar");
  assert.match(chart.canvas.innerHTML, /<rect\b/u);
  chart.change("y", "units");
  assert.match(chart.canvas.innerHTML, /Germany — 2026-01-01: 2/u);
  chart.change("x", "country");
  chart.change("aggregate", "avg");
  assert.match(chart.canvas.innerHTML, /Germany: 3/u);
  chart.change("dataset", "other");
  assert.deepEqual(chart.selects.y.children.map((option) => option.value), ["sales", "units"]);
  assert.equal(chart.selects.y.value, "units", "compatible selection survives dataset changes");
  assert.equal(chart.selects.x.value, "date");
  assert.equal(chart.selects.seriesBy.value, "");
  assert.match(chart.canvas.innerHTML, /units — 2026-01-01: 7/u);
});

test("regenerated legends keep working, preserve hidden series, and initialize only once", () => {
  const chart = mount();
  chart.legend.fire("click", chart.buttons()[0]);
  assert.equal(chart.buttons()[0].getAttribute("aria-pressed"), "false");
  chart.change("type", "bar");
  assert.ok(chart.groups()[0].attrs.has("hidden"));
  assert.equal(chart.buttons()[0].getAttribute("aria-pressed"), "false");
  chart.legend.fire("click", chart.buttons()[0].children[0]);
  assert.equal(chart.buttons()[0].getAttribute("aria-pressed"), "true");
  assert.ok(chart.groups().every((group) => !group.attrs.has("hidden")));
  chart.repeat();
  assert.equal(chart.panel.listeners.change.length, 1);
  assert.equal(chart.legend.listeners.click.length, 1);
});

test("a point-budget failure shows an inline message and a later control change recovers", () => {
  const chart = mount(Array.from({ length: 51 }, (_, index) => ({
    date: `2026-${String(Math.floor(index / 28) + 1).padStart(2, "0")}-${String(index % 28 + 1).padStart(2, "0")}`,
    region: index % 2 ? "East" : "West", units: index + 1,
  })));
  chart.change("dataset", "other");
  assert.equal(chart.canvas.children[0].className, "dk-chart-too-many");
  assert.match(chart.canvas.children[0].textContent, /50-point limit/u);
  assert.equal(chart.buttons().length, 0);
  chart.change("x", "region");
  assert.match(chart.canvas.innerHTML, /^<svg/u);
  assert.match(chart.canvas.innerHTML, /East/u);
  assert.equal(chart.buttons().length, 1);
});

test("option rebuilding treats hostile column names as text, never HTML", () => {
  const attack = '</script><img onerror="evil()">&\u2028';
  const chart = mount([{ date: "2026-01-01", [attack]: 7, region: "East" }]);
  chart.change("dataset", "other");
  assert.equal(chart.selects.y.children[0].value, attack);
  assert.equal(chart.selects.y.children[0].textContent, attack);
  assert.equal(chart.selects.y.children[0].innerHTML, "");
  assert.doesNotMatch(chart.canvas.innerHTML, /<script|<img/u);
});
