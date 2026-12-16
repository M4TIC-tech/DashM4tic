import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { renderShell } from "./shell.js";

const decode = (text: string) => text.replace(/&(amp|lt|gt|quot);/gu, (_, e: string) => ({ amp: "&", lt: "<", gt: ">", quot: '"' } as Record<string, string>)[e]);
class Element {
  dataset: Record<string, string> = {};
  children: Element[] = []; attrs: Record<string, string> = {}; value = ""; textContent = ""; className = ""; type = "";
  listeners: Record<string, ((event: { target: Element }) => void)[]> = {};
  private markup = "";
  setAttribute(key: string, value: string) { this.attrs[key] = value; }
  getAttribute(key: string) { return this.attrs[key] ?? null; }
  toggleAttribute(key: string, value: boolean) { if (value) this.attrs[key] = ""; else delete this.attrs[key]; }
  append(...items: Element[]) { this.children.push(...items); }
  replaceChildren(...items: Element[]) { this.children = items; this.markup = ""; }
  addEventListener(key: string, callback: (event: { target: Element }) => void) { (this.listeners[key] ??= []).push(callback); }
  closest() { return this; }
  contains(node: Element): boolean { return this.children.includes(node) || this.children.some((child) => child.contains(node)); }
  querySelectorAll(selector: string): Element[] {
    const key = selector === "g[data-dk-series]" ? "dkSeries" : selector === "[data-dk-toggle-series]" ? "dkToggleSeries" : "dkControl";
    return this.children.flatMap((child) => [...(child.dataset[key] !== undefined ? [child] : []), ...child.querySelectorAll(selector)]);
  }
  set innerHTML(value: string) {
    this.replaceChildren(); this.markup = value;
    for (const group of value.matchAll(/<g class="dk-chart-series-\d+" data-dk-series="([^"]*)" data-dk-series-index="(\d+)"/gu)) {
      const node = new Element(); node.dataset.dkSeries = decode(group[1]); node.dataset.dkSeriesIndex = group[2]; this.append(node);
    }
  }
  get innerHTML() { return this.markup; }
}

function mount(variant: Record<string, unknown>) {
  const data = [
    { date: "2026-01-01", country: "A", revenue: 20, profit: 4 },
    { date: "2026-02-01", country: "A", revenue: 30, profit: 6 },
    { date: "2026-01-01", country: "B", revenue: 10, profit: 2 },
  ];
  const html = renderShell([{ component: "ChartCard", props: { dataRef: ["sales", "other"], x: "date", y: "revenue", seriesBy: "country", controls: true, ...variant } }], { id: "test" },
    { sales: data, other: data.map(({ profit, ...row }) => ({ ...row, net: profit * 2 })) });
  const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gu)].find((match) => match[1].includes("function dkRenderChartSvg"))?.[1];
  assert.ok(script);
  const payload = new Element(); payload.textContent = html.match(/id="dk-datasets">([\s\S]*?)<\/script>/u)![1];
  const panel = new Element(), canvas = new Element(), legend = new Element();
  const config = decode(html.match(/data-dk-config="([^"]*)"/u)![1]);
  const selects: Record<string, Element> = {};
  for (const match of html.matchAll(/<select data-dk-control="([^"]+)"[^>]*>([\s\S]*?)<\/select>/gu)) {
    const select = new Element(); select.dataset.dkControl = match[1];
    for (const option of match[2].matchAll(/<option value="([^"]*)"( selected)?>([\s\S]*?)<\/option>/gu)) {
      const node = new Element(); node.value = decode(option[1]); select.append(node); if (option[2]) select.value = node.value;
    }
    selects[match[1]] = select; panel.append(select);
  }
  canvas.innerHTML = html.match(/data-dk-chart-canvas>([\s\S]*?)<\/div>/u)![1];
  const root = { dataset: { dkConfig: config } as Record<string, string>, querySelector(selector: string) {
    return selector.includes("canvas") ? canvas : selector.includes("legend") ? legend : panel;
  } };
  const context = { document: { getElementById: () => payload, querySelectorAll: () => [root], createElement: () => new Element() } };
  runInNewContext(script, context);
  return { canvas, legend, selects, panel,
    change(key: string, value: string) { selects[key].value = value; panel.listeners.change.forEach((fn) => fn({ target: selects[key] })); },
    repeat() { runInNewContext(script, context); },
  };
}

test("actual emitted area controls rerender across valid types and rewire legend buttons once", () => {
  const chart = mount({ type: "area" });
  chart.change("type", "bar"); assert.match(chart.canvas.innerHTML, /<rect /u);
  const button = chart.legend.querySelectorAll("[data-dk-toggle-series]")[0];
  chart.legend.listeners.click[0]({ target: button });
  chart.change("type", "area");
  assert.match(chart.canvas.innerHTML, /class="dk-chart-area"/u);
  assert.equal(chart.legend.querySelectorAll("[data-dk-toggle-series]")[0].attrs["aria-pressed"], "false");
  assert.ok(chart.canvas.children[0].attrs.hidden !== undefined);
  chart.change("type", "line"); assert.doesNotMatch(chart.canvas.innerHTML, /<rect |class="dk-chart-area"/u);
  chart.repeat(); assert.equal(chart.panel.listeners.change.length, 1); assert.equal(chart.legend.listeners.click.length, 1);
});

test("actual combo controls change y2 and rebuild its numeric options on dataset changes", () => {
  const chart = mount({ type: "combo", y2: "profit" });
  chart.change("y2", "revenue"); assert.match(chart.canvas.innerHTML, /data-dk-series="revenue"/u);
  chart.change("y2", "profit"); assert.match(chart.canvas.innerHTML, /profit — 2026-01-01: 6/u);
  chart.change("dataset", "other");
  assert.deepEqual(chart.selects.y2.children.map((node) => node.value), ["revenue", "net"]);
  assert.equal(chart.selects.y2.value, "revenue");
  chart.change("y2", "net"); assert.match(chart.canvas.innerHTML, /net — 2026-01-01: 12/u);
});
