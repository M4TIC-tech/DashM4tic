import assert from "node:assert/strict";
import { test } from "node:test";
import { loadBrandById } from "../../mcp-server/src/resources.js";
import { semanticFillTokens } from "./design-tokens.js";
import { renderShell } from "./shell.js";
import { polarStylesheet, stylesheet } from "./styles.js";

const fills = { success: "#CCFF33", warning: "#FF9900", danger: "#FF3333", neutral: "#9A9AA6", accent: "var(--dk-accent, #8B5CF6)" };
const textColors = {
  light: { success: ["#DCFFE0", "#155E2A"], warning: ["#FFF4D6", "#8A6100"], danger: ["#FFD9D9", "#8A0E0E"] },
  dark: { success: ["#103A1E", "#88E89F"], warning: ["#3E2C06", "#FFD76B"], danger: ["#3E0F0F", "#FF8A8A"] },
};

for (const mode of ["light", "dark"] as const) {
  test(`${mode} polar documents define all five fill tokens without changing text/badge tokens`, () => {
    const html = renderShell([{ component: "GaugeChart", props: { value: 83, max: 100, segments: [
      { from: 0, to: 60, tone: "success" }, { from: 60, to: 85, tone: "warning" }, { from: 85, to: 100, tone: "danger" },
    ] } }], loadBrandById("default", mode), {});
    assert.ok(html.includes(semanticFillTokens));
    for (const [tone, value] of Object.entries(fills)) {
      assert.equal(html.match(new RegExp(`--dk-fill-${tone}:([^;]+);`, "u"))?.[1], value);
      assert.ok(polarStylesheet.includes(`.dk-polar-tone-${tone} { --dk-polar-tone: var(--dk-fill-${tone}); }`));
    }
    for (const tone of ["success", "warning", "danger"] as const) {
      const [background, foreground] = textColors[mode][tone];
      assert.ok(html.includes(`--dk-${tone}-bg:${background};`));
      assert.ok(html.includes(tone === "danger" ? `--dk-danger-fg:var(--brand-color-danger,${foreground});` : `--dk-${tone}-fg:${foreground};`));
    }
    assert.ok(stylesheet.includes(".dk-trend-up { color: var(--dk-success-fg); }"));
    assert.ok(stylesheet.includes(".dk-trend-down { color: var(--dk-danger-fg); }"));
    assert.ok(html.includes(".dk-gauge-marker { fill: var(--dk-text); }"));
  });

  test(`${mode} radial progress inherits the same dedicated fill colors for every supported tone`, () => {
    const brand = loadBrandById("default", mode);
    for (const tone of ["accent", "success", "warning", "danger"] as const) {
      const html = renderShell([{ component: "RadialProgress", props: { value: 75, tone } }], brand, {});
      assert.ok(html.includes(`class="dk-card dk-radial-progress dk-polar-tone-${tone}"`));
      assert.ok(html.includes('class="dk-polar-fill dk-radial-progress-value"'));
      assert.ok(html.includes(`.dk-polar-tone-${tone} { --dk-polar-tone: var(--dk-fill-${tone}); }`));
      assert.ok(html.includes(`--dk-fill-${tone}:${fills[tone]};`));
      assert.ok(html.includes(".dk-polar-fill { fill: var(--dk-polar-tone, var(--dk-fill-accent)); }"));
      assert.doesNotMatch(polarStylesheet, /--dk-(?:success|warning|danger)-fg/u);
    }
  });
}

test("accent fills retain brand accent overrides and their purple fallback", () => {
  const brand = loadBrandById("default", "light");
  const html = renderShell([
    { component: "GaugeChart", props: { value: 83, max: 100, segments: [{ from: 0, to: 100, tone: "accent" }] } },
    { component: "RadialProgress", props: { value: 75, tone: "accent" } },
  ], { ...brand, colors: { ...brand.colors, accent: "#123456" } }, {});
  assert.ok(html.includes("--brand-color-accent:#123456;"));
  assert.ok(html.includes("--dk-accent:var(--brand-color-accent,#8B5CF6);"));
  assert.ok(html.includes("--dk-fill-accent:var(--dk-accent, #8B5CF6);"));
  assert.ok(html.includes(".dk-polar-tone-accent { --dk-polar-tone: var(--dk-fill-accent); }"));
});
