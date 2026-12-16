import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { DataTableSpec } from "@m4tic/core";
import { renderDataTable } from "./data-table.js";
import { renderShell } from "./shell.js";
import { managedSortingScript, sortingScript } from "./scripts.js";

const hash = (html: string) => createHash("sha256").update(html).digest("hex");
const decode = (text: string) => text.replace(/&quot;/gu, '"').replace(/&lt;/gu, "<").replace(/&gt;/gu, ">").replace(/&amp;/gu, "&");
const data = () => Array.from({ length: 25 }, (_, index) => ({
  region: index % 2 ? "EMEA" : "North America", revenue: (25 - index) * 1000,
}));
function props(filterable = true, sortable = true) {
  return DataTableSpec.parse({ component: "DataTable", props: {
    dataRef: "sales", filterable, pageSize: 10,
    columns: [{ key: "region", label: "Region", type: "string", sortable }, { key: "revenue", label: "Revenue", type: "currency", sortable }],
  } }).props;
}

type Event = { key?: string; preventDefault: () => void };
function control() {
  const attributes = new Map<string, string>();
  const listeners: Record<string, ((event: Event) => void)[]> = {};
  return {
    value: "", textContent: "", disabled: false, listeners,
    getAttribute(name: string) { return attributes.get(name) ?? null; },
    setAttribute(name: string, value: string) { attributes.set(name, value); },
    removeAttribute(name: string) { attributes.delete(name); },
    addEventListener(name: string, listener: (event: Event) => void) { (listeners[name] ??= []).push(listener); },
    fire(name: string, key?: string) {
      if (this.disabled && name === "click") return;
      listeners[name]?.forEach((listener) => listener({ key, preventDefault() {} }));
    },
  };
}

// Use the actual rendered cell text and emitted scripts, with only their DOM methods stubbed.
function mount(html: string) {
  const managed = html.includes(" data-dk-table-interactive");
  const headers = [...html.matchAll(/<th\b([^>]*)>/gu)].map((match, cellIndex) => {
    const header = {
      ...control(), cellIndex, tabIndex: -1,
      dataset: { sortable: match[1].match(/data-sortable="([^"]+)"/u)?.[1], type: match[1].match(/data-type="([^"]+)"/u)?.[1] },
      closest() { return managed ? {} : null; },
    };
    const sort = match[1].match(/aria-sort="([^"]+)"/u)?.[1];
    if (sort) header.setAttribute("aria-sort", sort);
    return header;
  });
  const body = html.match(/<tbody>([\s\S]*?)<\/tbody>/u)?.[1] ?? "";
  const rows = [...body.matchAll(/<tr([^>]*)>([\s\S]*?)<\/tr>/gu)].map((match) => ({
    hidden: /\bhidden\b/u.test(match[1]),
    cells: [...match[2].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gu)].map((cell) => ({ textContent: decode(cell[1]) })),
  }));
  const tbody = { rows, appendChild(row: typeof rows[number]) {
    this.rows.splice(this.rows.indexOf(row), 1);
    this.rows.push(row);
  } };
  const input = managed ? control() : null;
  const prev = /<button\b[^>]*\bdata-page-prev\b/u.test(html) ? control() : null;
  const next = /<button\b[^>]*\bdata-page-next\b/u.test(html) ? control() : null;
  const label = /<span\b[^>]*\bdata-page-label\b/u.test(html) ? control() : null;
  const table = { tBodies: [tbody], querySelectorAll: () => headers };
  const card = {
    dataset: { pageSize: html.match(/data-page-size="(\d+)"/u)?.[1] } as Record<string, string>,
    querySelectorAll: () => headers,
    querySelector(selector: string) {
      switch (selector) {
        case "tbody": return tbody;
        case ".dk-table-filter": return input;
        case "[data-page-prev]": return prev;
        case "[data-page-next]": return next;
        case "[data-page-label]": return label;
        default: throw new Error(`Unexpected selector: ${selector}`);
      }
    },
  };
  const document = { currentScript: { closest: () => card }, querySelectorAll: () => [table] };
  const script = html.match(/<script>([\s\S]*?)<\/script>/u)?.[1];
  if (script && managed) runInNewContext(script, { document });
  return {
    headers, tbody, input, prev, next, label,
    visible: () => tbody.rows.filter((row) => !row.hidden),
    filter(query: string) { assert.ok(input); input.value = query; input.fire("input"); },
    shellSort: () => runInNewContext(managed ? managedSortingScript : sortingScript, { document }),
    repeat: () => { assert.ok(script); runInNewContext(script, { document }); },
  };
}

for (const [sortable, count, expected] of [
  [false, 5, "c1b275d01a4ff59bf28811227daee9c76e683f0a1ddb070840e472ca4e61761e"],
  [false, 25, "ab18d9bc9f30de6fd4981f9e29bc8053ab4bac401e7d0c7763ceb1fb5b60e0d8"],
  [true, 5, "14a10be07a142ef96eb98c1bad56c6a225839d91297d2aab4ef4885324e09dac"],
  [true, 25, "1326e712945a4bdfb9bc88f26d9e98eb68e2a70b17f3102f2c831afb357095a8"],
] as const) {
  test(`filter absent/false preserves recorded 0.3.0 table bytes (sortable=${sortable}, rows=${count})`, () => {
    for (const omitted of [true, false]) {
      const config = props(false, sortable);
      if (omitted) Reflect.deleteProperty(config, "filterable");
      const rows = Array.from({ length: count }, (_, index) => ({ region: `Row ${index + 1}`, revenue: (index + 1) * 1000 }));
      assert.equal(hash(renderDataTable(config, rows)), expected);
    }
  });
}

test("filterable tables emit one guarded controller and accessible search/sort controls", () => {
  const html = renderDataTable(props(), data());
  assert.match(html, /<input class="dk-table-filter" type="search" placeholder="Filter…" aria-label="Filter table" id="dk-table-0-filter" name="dk-table-0-filter" autocomplete="off">/u);
  assert.match(html, /data-sortable="true" data-type="currency" aria-sort="none"/u);
  assert.equal((html.match(/<script>/gu) ?? []).length, 1);
  assert.match(html, /dkTableReady/u);
  const table = mount(html);
  table.shellSort();
  table.repeat();
  assert.equal(table.headers[0].listeners.click.length, 1);
  assert.equal(table.headers[1].listeners.click.length, 1);
  assert.equal(table.input?.listeners.input.length, 1);
  table.headers[1].fire("click");
  assert.equal(table.headers[1].getAttribute("aria-sort"), "ascending");
  assert.equal(table.visible()[0].cells[1].textContent, "$1,000.00");
  table.headers[1].fire("click");
  assert.equal(table.headers[1].getAttribute("aria-sort"), "descending");
  assert.equal(table.visible()[0].cells[1].textContent, "$25,000.00");
});

test("filter, sort, and pagination share row order and reset the current slice correctly", () => {
  const table = mount(renderDataTable(props(), data()));
  table.headers[1].fire("click");
  table.next?.fire("click");
  assert.equal(table.label?.textContent, "Page 2 of 3");
  table.filter("eMeA");
  assert.equal(table.label?.textContent, "Page 1 of 2");
  assert.equal(table.visible().length, 10);
  assert.ok(table.visible().every((row) => row.cells[0].textContent === "EMEA"));
  assert.equal(table.visible()[0].cells[1].textContent, "$2,000.00");
  table.next?.fire("click");
  assert.equal(table.label?.textContent, "Page 2 of 2");
  assert.equal(table.visible().length, 2);
  assert.equal(table.next?.disabled, true);
  table.headers[1].fire("click");
  assert.equal(table.label?.textContent, "Page 1 of 2");
  assert.equal(table.visible()[0].cells[1].textContent, "$24,000.00");
  table.filter("no matching rows");
  assert.equal(table.visible().length, 0);
  assert.equal(table.label?.textContent, "Page 0 of 0");
  assert.equal(table.prev?.disabled, true);
  assert.equal(table.next?.disabled, true);
  table.filter("");
  assert.equal(table.visible().length, 10);
  assert.equal(table.label?.textContent, "Page 1 of 3");
});

test("currency/date/number sorting parses displayed values and keyboard sorting updates aria", () => {
  const config = props();
  config.pageSize = 2;
  config.columns.push({ key: "date", label: "Date", type: "date", sortable: true }, { key: "units", label: "Units", type: "number", sortable: true });
  const table = mount(renderDataTable(config, [
    { region: "B", revenue: 1000, date: "2026-02-01", units: 10 },
    { region: "C", revenue: 10, date: "2026-03-01", units: 1 },
    { region: "A", revenue: 2, date: "2026-01-01", units: 2 },
  ]));
  table.headers[2].fire("keydown", "Enter");
  assert.deepEqual(table.visible().map((row) => row.cells[2].textContent), ["2026-01-01", "2026-02-01"]);
  table.headers[3].fire("click");
  assert.deepEqual(table.visible().map((row) => row.cells[3].textContent), ["1", "2"]);
  assert.equal(table.headers[2].getAttribute("aria-sort"), null);
  table.headers[1].fire("click");
  assert.deepEqual(table.visible().map((row) => row.cells[1].textContent), ["$2.00", "$10.00"]);
  table.headers[0].fire("keydown", " ");
  assert.deepEqual(table.visible().map((row) => row.cells[0].textContent), ["A", "B"]);
  assert.equal(table.headers[0].getAttribute("aria-sort"), "ascending");
});

test("filtering without pagination or sortable columns still works", () => {
  const table = mount(renderDataTable(props(true, false), data().slice(0, 5)));
  assert.equal(table.prev, null);
  assert.equal(table.next, null);
  assert.equal(table.headers[0].listeners.click, undefined);
  table.filter("$24,000");
  assert.equal(table.visible().length, 1);
  assert.equal(table.visible()[0].cells[1].textContent, "$24,000.00");
});

test("legacy sortable tables retain the shell script and update aria-sort", () => {
  const config = props(false);
  const html = renderShell([{ component: "DataTable", props: config }], { id: "test" }, { sales: data().slice(0, 5) });
  assert.match(html, /data-sortable="true"/u);
  assert.match(html, /<script>[\s\S]*function sortRows\(/u);
  const table = mount(renderDataTable(config, data().slice(0, 5)));
  table.shellSort();
  table.headers[0].fire("click");
  assert.equal(table.headers[0].getAttribute("aria-sort"), "ascending");
  assert.equal(table.visible()[0].cells[0].textContent, "EMEA");
});

test("table filtering scripts do not embed dataset text and instances remain independent", () => {
  const attack = '<script>globalThis.evilMarker=1</script>"&';
  const html = renderDataTable(props(), [{ region: attack, revenue: 1 }, { region: "EMEA", revenue: 2 }]);
  assert.equal((html.match(/<script>/gu) ?? []).length, 1);
  assert.match(html, /&lt;script&gt;globalThis.evilMarker=1&lt;\/script&gt;/u);
  assert.doesNotMatch(html.match(/<script>([\s\S]*?)<\/script>/u)?.[1] ?? "", /evilMarker/u);
  const first = mount(html);
  const second = mount(renderDataTable(props(), data()));
  first.filter("evilMarker");
  assert.equal(first.visible().length, 1);
  assert.equal(second.visible().length, 10);
});
