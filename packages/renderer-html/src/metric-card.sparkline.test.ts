import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { MetricCardSpec } from "@m4tic/core";
import { renderMetricCard } from "./metric-card.js";
import { renderShell } from "./shell.js";

test("sparkline is an additive finite 2–64-value prop with optional tone", () => {
  for (const sparkline of [[1, 2], Array.from({ length: 64 }, (_, i) => i)]) for (const sparklineTone of [undefined, "accent", "success", "danger"]) {
    assert.equal(MetricCardSpec.safeParse({ component: "MetricCard", props: { label: "Total", value: 42, sparkline, sparklineTone } }).success, true);
  }
  for (const sparkline of [[], [1], Array(65).fill(1), [1, NaN], [1, Infinity]]) {
    assert.equal(MetricCardSpec.safeParse({ component: "MetricCard", props: { label: "Total", value: 42, sparkline } }).success, false);
  }
});

test("metric HTML is byte-identical without sparkline, including a standalone tone", () => {
  for (const sparklineTone of [undefined, "accent", "success", "danger"] as const) {
    const html = renderMetricCard({ label: "Total", value: 42, format: "number", sparklineTone });
    assert.equal(createHash("sha256").update(html).digest("hex"), "487751acdc94fb511f002ab8a31b3296e96f4913913bb7aa8a7c8675bd181731");
  }
});

test("sparklines are deterministic axis-free SVG with finite paths and token-based tones", () => {
  for (const sparkline of [[0, 0], [-5, 0, 5], [Number.MAX_VALUE, -Number.MAX_VALUE]]) for (const sparklineTone of ["accent", "success", "danger"] as const) {
    const spec = { component: "MetricCard", props: { label: '<script>"&', value: 42, sparkline, sparklineTone } };
    const html = renderShell([spec], { id: "test" }, {});
    assert.equal(html, renderShell([spec], { id: "test" }, {}));
    assert.match(html, new RegExp(`class="dk-sparkline dk-sparkline-${sparklineTone}"`, "u"));
    assert.equal((html.match(/<path /gu) ?? []).length, 1);
    const svg = html.match(/<svg class="dk-sparkline[\s\S]*?<\/svg>/u)?.[0];
    assert.ok(svg);
    assert.doesNotMatch(svg, /<text|NaN|Infinity/u);
    assert.match(html, /&lt;script&gt;&quot;&amp;/u);
    assert.match(html, /stroke="currentColor"/u);
    assert.match(html, /var\(--dk-success-fg\)/u);
    assert.match(html, /var\(--dk-danger-fg\)/u);
  }
});
