import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { z } from "zod";
import { ChartCardSpec } from "@m4tic/core";
import { renderChartCard } from "./chart-card.js";
import { isSeriesReference, resolveChartSeries } from "./chart-series.js";
import { renderShell } from "./shell.js";
import { interactiveStylesheet } from "./styles.js";

const rows = [
  { date: "2026-02-01", country: "Japan", revenue: 30 },
  { date: "2026-01-01", country: "Germany", revenue: 20 },
  { date: "2026-01-01", country: "Japan", revenue: 10 },
  { date: "2026-02-01", country: "Germany", revenue: 40 },
];
const hash = (html: string) => createHash("sha256").update(html).digest("hex");
const decode = (text: string) => text.replace(/&quot;/gu, '"').replace(/&lt;/gu, "<").replace(/&gt;/gu, ">").replace(/&amp;/gu, "&");

function reference(type: "line" | "bar", interactive?: boolean, input = rows) {
  const { props } = ChartCardSpec.parse({ component: "ChartCard", props: {
    title: "Country Revenue", type, dataRef: "sales", x: "date", y: "revenue",
    seriesBy: "country", format: "currency", ...(interactive === undefined ? {} : { interactive }),
  } });
  assert.ok(isSeriesReference(props));
  return renderChartCard(props, resolveChartSeries(input, props));
}

function element(attributes: string) {
  const attrs = new Map([...attributes.matchAll(/([\w-]+)="([^"]*)"/gu)].map((match) => [match[1], decode(match[2])]));
  if (/(?:^|\s)hidden(?:\s|$)/u.test(attributes)) attrs.set("hidden", "");
  const dataset = Object.fromEntries([...attrs].filter(([key]) => key.startsWith("data-")).map(([key, value]) =>
    [key.slice(5).replace(/-([a-z])/gu, (_, letter: string) => letter.toUpperCase()), value],
  ));
  const listeners: Record<string, (() => void)[]> = {};
  return {
    dataset, value: "", attrs, listeners,
    getAttribute(name: string) { return attrs.get(name) ?? null; },
    setAttribute(name: string, value: string) { attrs.set(name, value); },
    toggleAttribute(name: string, enabled: boolean) { if (enabled) attrs.set(name, ""); else attrs.delete(name); },
    addEventListener(name: string, callback: () => void) { (listeners[name] ??= []).push(callback); },
    fire(name: string) { listeners[name]?.forEach((listener) => listener()); },
  };
}

// Execute the emitted script against its small DOM surface; no browser or DOM dependency.
function mount(html: string) {
  const allGroups = [...html.matchAll(/<g\b([^>]*)>/gu)].map((match) => element(match[1]));
  const groups = allGroups.filter((group) => group.dataset.dkSeries !== undefined);
  const types = allGroups.filter((group) => group.dataset.dkChartType !== undefined);
  const buttons = [...html.matchAll(/<button\b([^>]*)>/gu)].map((match) => element(match[1]));
  const select = html.includes('class="dk-chart-type-toggle"') ? element("") : null;
  if (select) select.value = html.match(/<option value="(line|bar)" selected>/u)?.[1] ?? "";
  const root = {
    dataset: {} as Record<string, string>,
    querySelectorAll(selector: string) {
      if (selector === "[data-dk-series]") return groups;
      if (selector === "[data-dk-toggle-series]") return buttons;
      if (selector === "[data-dk-chart-type]") return types;
      throw new Error(`Unexpected selector: ${selector}`);
    },
    querySelector() { return select; },
  };
  const script = html.match(/<script>([\s\S]*?)<\/script>/u)?.[1];
  assert.ok(script);
  const context = { document: { currentScript: { closest: () => root } } };
  runInNewContext(script, context);
  return { groups, types, buttons, select, context, repeat: () => runInNewContext(script, context) };
}

test("interactive is an optional boolean on all three chart schema alternatives", () => {
  const schema = z.toJSONSchema(ChartCardSpec, { io: "input", target: "draft-7" });
  const choices = (schema.properties?.props as { anyOf: { properties: Record<string, { type: string }>; required: string[] }[] }).anyOf;
  assert.equal(choices.length, 3);
  for (const choice of choices) {
    assert.equal(choice.properties.interactive.type, "boolean");
    assert.ok(!choice.required.includes("interactive"));
  }
});

for (const [type, inlineHash, seriesHash] of [
  ["bar", "a26a86dc3b146901444b73455a7c1478ad4c72ebb2e73a0679086cbafc2fbbb1", "00350928286ddb45c502eba8e11fbb936d6102087e04fe0f4d495425b78189ab"],
  ["line", "5e2a18ef3155f0fddb279112abcfb5235872efb8311252eb3b0fdc1321ffbfbd", "cbf208f93d0f0f8baa8e13cb0765d7ee44fafc0a76ce8d2c6d518fba70890ad3"],
] as const) {
  test(`non-interactive ${type} inline/simple/series HTML matches recorded 0.3.0 bytes`, () => {
    const data = [{ label: "EMEA", value: 742000 }, { label: "NA", value: 875000 }];
    for (const interactive of [undefined, false]) {
      const common = { title: "Legacy Revenue", type, format: "currency", ...(interactive === undefined ? {} : { interactive }) };
      const inline = ChartCardSpec.parse({ component: "ChartCard", props: { ...common, data } });
      const simple = ChartCardSpec.parse({ component: "ChartCard", props: { ...common, dataRef: "sales", labelKey: "region", valueKey: "revenue" } });
      assert.equal(hash(renderChartCard(inline.props)), inlineHash);
      assert.equal(hash(renderChartCard(simple.props, data.map(({ label, value }) => ({ region: label, revenue: value })))), inlineHash);
      assert.equal(hash(reference(type, interactive)), seriesHash);
    }
  });
}

test("interactive series charts pre-render both types, share axes, and include one short script", () => {
  for (const type of ["line", "bar"] as const) {
    const html = reference(type, true);
    assert.equal((html.match(/data-dk-chart-type=/gu) ?? []).length, 2);
    assert.equal((html.match(/data-dk-series=/gu) ?? []).length, 4);
    assert.equal((html.match(/data-dk-toggle-series=/gu) ?? []).length, 2);
    assert.equal((html.match(/<path\b/gu) ?? []).length, 2);
    assert.equal((html.match(/<rect\b/gu) ?? []).length, 4);
    assert.equal((html.match(/<script>/gu) ?? []).length, 1);
    assert.match(html, /class="dk-chart-type-toggle"/u);
    const script = html.match(/<script>([\s\S]*?)<\/script>/u)?.[1] ?? "";
    assert.ok(script.trim().split("\n").length <= 40);
    assert.doesNotMatch(script, /createElementNS|setAttribute\("d"|innerHTML|eval\(/u);
  }
});

test("legend toggles both variants and hidden-series choices survive chart-type changes", () => {
  const chart = mount(reference("line", true));
  assert.equal(chart.types.find((group) => group.dataset.dkChartType === "bar")?.attrs.has("hidden"), true);
  chart.buttons[0].fire("click");
  assert.equal(chart.buttons[0].getAttribute("aria-pressed"), "false");
  assert.ok(chart.groups.filter((group) => group.dataset.dkSeriesIndex === "0").every((group) => group.attrs.has("hidden")));
  assert.ok(chart.groups.filter((group) => group.dataset.dkSeriesIndex === "1").every((group) => !group.attrs.has("hidden")));
  assert.ok(chart.select);
  chart.select.value = "bar";
  chart.select.fire("change");
  assert.equal(chart.types.find((group) => group.dataset.dkChartType === "bar")?.attrs.has("hidden"), false);
  assert.equal(chart.types.find((group) => group.dataset.dkChartType === "line")?.attrs.has("hidden"), true);
  assert.ok(chart.groups.filter((group) => group.dataset.dkSeriesIndex === "0").every((group) => group.attrs.has("hidden")));
  chart.buttons[0].fire("click");
  assert.equal(chart.buttons[0].getAttribute("aria-pressed"), "true");
  assert.ok(chart.groups.every((group) => !group.attrs.has("hidden")));
  assert.match(interactiveStylesheet, /\[data-dk-chart-interactive\] \[hidden\]\s*\{ display: none !important;/u);
});

test("chart controllers initialize once and keep multiple charts independent", () => {
  const first = mount(reference("line", true));
  const second = mount(reference("bar", true));
  first.repeat();
  assert.equal(first.buttons[0].listeners.click.length, 1);
  first.buttons[0].fire("click");
  assert.ok(second.groups.every((group) => !group.attrs.has("hidden")));
  assert.equal(second.buttons[0].getAttribute("aria-pressed"), "true");
});

test("interactive inline and simple-reference charts keep a single type and a togglable series", () => {
  for (const source of [{ data: [{ label: "NA", value: 10 }] }, { dataRef: "sales", labelKey: "region", valueKey: "revenue" }]) {
    const { props } = ChartCardSpec.parse({ component: "ChartCard", props: { type: "bar", title: "Revenue", interactive: true, ...source } });
    const html = renderChartCard(props, "dataRef" in source ? [{ region: "NA", revenue: 10 }] : undefined);
    const chart = mount(html);
    assert.equal(chart.types.length, 1);
    assert.equal(chart.select, null);
    chart.buttons[0].fire("click");
    assert.ok(chart.groups[0].attrs.has("hidden"));
  }
});

test("malicious series names are escaped in attributes/text and never interpolated into JS", () => {
  const attack = 'A "<script>globalThis.evilMarker = 1</script>&';
  const html = reference("line", true, rows.map((row) => ({ ...row, country: row.country === "Germany" ? attack : row.country })));
  assert.match(html, /data-dk-toggle-series="A &quot;&lt;script&gt;/u);
  assert.equal((html.match(/<script>/gu) ?? []).length, 1);
  const script = html.match(/<script>([\s\S]*?)<\/script>/u)?.[1] ?? "";
  assert.doesNotMatch(script, /evilMarker|Germany|Japan/u);
  const chart = mount(html);
  const button = chart.buttons.find((item) => item.dataset.dkToggleSeries === attack);
  assert.ok(button);
  button.fire("click");
  assert.equal(button.getAttribute("aria-pressed"), "false");
  assert.equal("evilMarker" in chart.context, false);
});

// Phase 0 resets this one document snapshot to 0.6.0 for tokens/CSS/grid-gap styling.
// Scrollbar fix refreshes this CSS-dependent document hash; behavioral assertions are retained.
test("the complete default document matches the baseline with themed scrollbars", () => {
  for (const explicitFalse of [false, true]) {
    const specs = [{ component: "DashboardGrid", props: { children: [
      { span: 8, spec: { component: "ChartCard", props: { title: "Country Revenue", type: "line", dataRef: "sales", x: "date", y: "revenue", seriesBy: "country", format: "currency", ...(explicitFalse ? { interactive: false } : {}) } } },
      { span: 4, spec: { component: "DataTable", props: { dataRef: "sales", pageSize: 2, columns: [{ key: "country", label: "Country", type: "string" }, { key: "revenue", label: "Revenue", type: "currency" }], ...(explicitFalse ? { filterable: false } : {}) } } },
    ] } }];
    assert.equal(hash(renderShell(specs, { id: "test" }, { sales: rows })), "acc6851f16ed6ba4b9c0f1e89fe40436094866e58dc0fe5d06cfb9fd03115be5");
  }
});
