import assert from "node:assert/strict";
import { test } from "node:test";
import { icons, iconViewBox } from "./icons.js";

const names = [
  "home", "chart", "table", "wallet", "settings", "bell", "search", "calendar",
  "user", "sun", "moon", "arrow-up", "arrow-down", "dots", "external", "check",
];

test("all 16 source icons are available", () => {
  assert.deepEqual(Object.keys(icons).sort(), [...names].sort());
});

test("icons contain only painted SVG paths with non-empty finite path data", () => {
  const path = /<path (?:fill="currentColor"|fill="none" stroke="currentColor" stroke-width="1\.32" stroke-linecap="round" stroke-linejoin="round") d="(M[MaLZ0-9. -]+)"\/>/gu;

  for (const [name, markup] of Object.entries(icons)) {
    const paths = [...markup.matchAll(path)];
    assert.ok(paths.length, `${name} must contain a non-empty path with supported paint`);
    assert.equal(paths.map(([element]) => element).join(""), markup, name);
    for (const [, data] of paths) {
      assert.match(data, /[aL]/u, `${name} must draw a segment`);
      assert.doesNotMatch(data, /\.\d{3,}/u, `${name} exceeds two decimal places`);
    }
  }
});

test("stroke icons share the same currentColor stroke and round caps and joins", () => {
  const stroked = Object.values(icons).filter((markup) => markup.includes("stroke="));
  assert.ok(stroked.length > 0);
  for (const markup of stroked) {
    assert.match(markup, /stroke="currentColor" stroke-width="1\.32" stroke-linecap="round" stroke-linejoin="round"/u);
  }
});

test("icon markup has a shared 24-by-24 viewBox for SVG rendering", () => {
  assert.equal(iconViewBox, "0 0 24 24");
});
