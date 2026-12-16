import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { DonutChartSpec } from "@m4tic/core";
import { renderDonutChart } from "./donut-chart.js";
import { renderShell } from "./shell.js";

const hash = (html: string) => createHash("sha256").update(html).digest("hex");
const base = { title: "Revenue split", data: [{ label: "A", value: 25 }, { label: "B", value: 75 }], format: "percent" as const, showLegend: true };

test("donut schemas add optional variants/hole ratio while retaining 2–6 positive slices", () => {
  for (const variant of [undefined, "donut", "pie"]) for (const innerRadiusRatio of [undefined, 0, 0.6, 0.9]) {
    assert.ok(DonutChartSpec.safeParse({ component: "DonutChart", props: { ...base, variant, innerRadiusRatio } }).success);
  }
  for (const innerRadiusRatio of [-0.1, 1, Infinity]) assert.equal(DonutChartSpec.safeParse({ component: "DonutChart", props: { ...base, innerRadiusRatio } }).success, false);
  for (const values of [[1], Array(7).fill(1), [0, 1], [-1, 1]]) assert.equal(DonutChartSpec.safeParse({ component: "DonutChart", props: { data: values.map((value) => ({ label: "A", value })) } }).success, false);
});

test("default donut component and defensive edge cases match pre-refactor 0.7.0 bytes", () => {
  const cases = [[25, 75], [100], [], [0, 0], [-1, 25, 75], [Number.MAX_VALUE, Number.MAX_VALUE]];
  const expected = ["a0270ca1c9387e0c6cfc78fb9c6caadd9540dec66f6462f97e44a4e9799f75da", "0f880c925c920ad7a394b956f8ded731b5b6d68c8e425b2504a68ad0bef622a9", "19afdff9082c92f7d1d02244f00b5ab35bdada3464a1cbb030eb00c07b55b0d2", "7647a8a3352f0e55cdaf032cfd767b24d78e61b8fbe8bd459da65fbc95627d43", "f049636aaa66b4b6456c7381cccb8a820c688f3e58e9c7b2a73b8171cd280fc9", "6149ec7ae9799a49b9cfc02132356b44f6093b5201ca3bc18a51ad15973c31a6"];
  cases.forEach((values, index) => {
    const props = { ...base, data: values.map((value, i) => ({ label: `Market ${i}`, value })) };
    const html = renderDonutChart(props);
    assert.equal(hash(html), expected[index]);
    assert.equal(renderDonutChart({ ...props, variant: "donut", innerRadiusRatio: 0.6 }), html);
  });
});

test("default donut light/dark documents retain the pre-refactor hashes and CSS", () => {
  for (const [mode, expected] of [["light", "151d9a69b0091ffd350e07fd562026232b318e8d4e1c5f440e3a535871c2e44d"], ["dark", "44a880fe204351cf8109c32fcf17ce440f4f82aca8a0fd2b63f20f3bd0dd4e5a"]] as const) {
    const html = renderShell([{ component: "DonutChart", props: { title: base.title, data: base.data, format: base.format } }], { id: "baseline", mode }, {});
    assert.equal(hash(html), expected);
  }
});

test("pie ignores hole ratio and renders center-joined wedges and a complete 100% disk", () => {
  const pie = renderDonutChart({ ...base, variant: "pie" });
  assert.equal(renderDonutChart({ ...base, variant: "pie", innerRadiusRatio: 0.9 }), pie);
  assert.equal((pie.match(/L 50 50 Z/gu) ?? []).length, 2);
  assert.doesNotMatch(pie, /A 26\.4/u);
  for (const data of [[{ label: "All", value: 100 }], [{ label: "Zero", value: 0 }]]) {
    const disk = renderDonutChart({ ...base, variant: "pie", data });
    assert.equal((disk.match(/ A /gu) ?? []).length, 2);
    assert.doesNotMatch(disk, /<circle|stroke-dasharray|pathLength/u);
  }
  const donut = renderDonutChart({ ...base, data: [{ label: "All", value: 100 }] });
  assert.equal((donut.match(/ A /gu) ?? []).length, 4);
});

test("custom donut radii change only geometry and pie titles/legends remain escaped and accessible", () => {
  for (const ratio of [0.3, 0.9]) assert.ok(renderDonutChart({ ...base, innerRadiusRatio: ratio }).includes(`A ${44 * ratio} ${44 * ratio}`));
  const attack = '</title><script>evil()</script><img src=x onerror="evil()">&';
  const html = renderDonutChart({ ...base, variant: "pie", title: attack, data: [{ label: attack, value: 1 }, { label: "B", value: 2 }] });
  assert.match(html, /role="img"/u); assert.match(html, /dk-donut-legend/u);
  assert.match(html, /&lt;\/title&gt;&lt;script&gt;/u);
  assert.doesNotMatch(html, /<script|<img|NaN|undefined/u);
});
