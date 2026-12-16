import assert from "node:assert/strict";
import { test } from "node:test";
import { loadBrandById } from "../../mcp-server/src/resources.js";
import { renderShell } from "./shell.js";
import { stylesheet } from "./styles.js";

test("all scrolling containers share thin, transparent-track scrollbar styling", () => {
  const rule = stylesheet.match(/:where\(([^)]+)\)\s*\{\s*scrollbar-width: thin;\s*scrollbar-color: ([^;]+);/u);
  assert.ok(rule);
  for (const selector of [":root", "body", ".te-dashboard--fixed", ".dk-chart-scroll", ".dk-table-scroll",
    ".dk-metric", ".dk-donut-content", ".dk-leaderboard-list", ".dk-progress"]) assert.ok(rule[1].includes(selector));
  assert.equal(rule[2], "var(--brand-color-border, var(--dk-border, #DCDCE3)) transparent");
  assert.match(stylesheet, /::-webkit-scrollbar \{\s*width: 8px;\s*height: 8px;/u);
  assert.match(stylesheet, /::-webkit-scrollbar-corner \{\s*background: transparent;/u);
  assert.match(stylesheet, /::-webkit-scrollbar-thumb \{\s*background: var\(--brand-color-border, var\(--dk-border, #DCDCE3\)\);\s*border-radius: 4px;/u);
  assert.match(stylesheet, /::-webkit-scrollbar-thumb:hover \{\s*background: var\(--brand-color-muted, var\(--dk-text-muted, #686873\)\);/u);
});

for (const [mode, border, surface, muted] of [["light", "#DCDCE3", "#FFFFFF", "#686873"],
  ["dark", "#2A2A31", "#111115", "#9A9AA6"]] as const) {
  test(`${mode} scrollbars use the correct native scheme and brand thumb/hover tokens`, () => {
    const brand = loadBrandById("default", mode);
    const html = renderShell([{ component: "DataTable", props: {
      dataRef: "rows", pageSize: 1, columns: [{ key: "region", label: "Region", type: "string" }],
    } }], brand, { rows: [{ region: "North America" }, { region: "EMEA" }] });
    assert.ok(html.includes(`:root{color-scheme:${mode};`));
    assert.ok(html.includes(`--brand-color-border:${border};`));
    assert.ok(html.includes(`--brand-color-surface:${surface};`));
    assert.ok(html.includes(`--brand-color-muted:${muted};`));
    assert.match(html, /class="dk-table-scroll"/u);
    assert.match(html, /Page 1 of 2/u);
    // Styling must not replace the explicit mode with an OS-preference-dependent scheme.
    assert.doesNotMatch(html, /color-scheme:\s*light dark/u);
    assert.match(html, /scrollbar-color: var\(--brand-color-border, var\(--dk-border, #DCDCE3\)\) transparent/u);
  });
}
