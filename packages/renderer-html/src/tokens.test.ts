import assert from "node:assert/strict";
import { test } from "node:test";
import { baseTheme, type BaseMode, type BrandConfig } from "@m4tic/core";
import { renderShell } from "./shell.js";
import { stylesheet, interactiveStylesheet, controlsStylesheet } from "./styles.js";

const modes = {
  light: { bg: "#F7F7F9", surface: "#FFFFFF", alt: "#FAFAFD", hover: "#EEEEF3", border: "#DCDCE3", text: "#09090B", muted: "#686873",
    focus: "rgba(139,92,246,0.4)", success: ["#DCFFE0", "#155E2A"], warning: ["#FFF4D6", "#8A6100"],
    danger: ["#FFD9D9", "#8A0E0E"], neutral: ["#EEEEF3", "#686873"] },
  dark: { bg: "#09090B", surface: "#111115", alt: "#18181D", hover: "#1E1E24", border: "#2A2A31", text: "#F7F7F9", muted: "#9A9AA6",
    focus: "rgba(198,168,255,0.6)", success: ["#103A1E", "#88E89F"], warning: ["#3E2C06", "#FFD76B"],
    danger: ["#3E0F0F", "#FF8A8A"], neutral: ["#1E1E24", "#9A9AA6"] },
};
const palette = ["#8B5CF6", "#00FFFF", "#FF00CC", "#FF9900", "#CCFF33", "#FFFA1C", "#C6A8FF", "#7440DC"];

for (const mode of ["light", "dark"] as BaseMode[]) {
  test(`${mode} defaults define every requested surface, semantic, accent, and series token`, () => {
    const html = renderShell([], { id: "tokens", mode }, {});
    const colors = modes[mode];
    for (const [token, brand, value] of [
      ["bg", "background", colors.bg], ["surface", "surface", colors.surface], ["surface-hover", "hover", colors.hover],
      ["border", "border", colors.border], ["text", "text", colors.text], ["text-muted", "muted", colors.muted],
    ]) assert.ok(html.includes(`--dk-${token}:var(--brand-color-${brand},${value});`));
    assert.ok(html.includes(`--dk-surface-alt:${colors.alt};`));
    assert.ok(html.includes(`--dk-focus-ring:${colors.focus};`));
    assert.ok(html.includes("--dk-accent:var(--brand-color-accent,#8B5CF6);"));
    assert.ok(html.includes("--dk-accent-strong:#7440DC;--dk-accent-soft:#C6A8FF;"));
    for (const status of ["success", "warning", "danger", "neutral"] as const) {
      assert.ok(html.includes(`--dk-${status}-bg:${colors[status][0]};`));
      assert.ok(html.includes(status === "danger" ? `--dk-danger-fg:var(--brand-color-danger,${colors.danger[1]});`
        : `--dk-${status}-fg:${colors[status][1]};`));
    }
    palette.forEach((color, index) => {
      assert.ok(html.includes(`--dk-series-${index}:${color};`));
      assert.ok(html.includes(`.dk-chart-series-${index} { --dk-chart-series-color: var(--dk-series-${index}); }`));
      if (index < 6) assert.ok(html.includes(`.dk-donut-color-${index} { --dk-donut-color: var(--dk-series-${index}); }`));
    });
    assert.ok(html.includes(`color-scheme:${mode};`));
  });
}

test("the token selector cannot interpolate unsafe runtime mode values into CSS", () => {
  const brand = { id: "tokens", mode: 'dark;}</style><script>unsafeMode()</script>' } as unknown as BrandConfig;
  const html = renderShell([], brand, {});
  assert.match(html, /color-scheme:light;/u);
  assert.doesNotMatch(html, /unsafeMode/u);
});

test("matching brand roles, spacing, fonts, radius, and shadows retain precedence over defaults", () => {
  const brand = { ...baseTheme, mode: "dark" as const, colors: { ...baseTheme.colors, surface: "#123456", accent: "#abcdef" },
    fonts: { body: '"Helvetica Neue", Arial, sans-serif', heading: "Company Headings, sans-serif" },
    spacing: { sm: "10px", md: "20px", lg: "30px" }, radius: { md: "12px" }, shadows: { md: "none" } };
  const html = renderShell([], brand, {});
  for (const declaration of ["--brand-color-surface:#123456;", "--brand-color-accent:#abcdef;",
    '--brand-font-body:"Helvetica Neue", Arial, sans-serif;', "--brand-space-md:20px;", "--brand-radius-md:12px;", "--brand-shadow-md:none;",
    "--dk-surface:var(--brand-color-surface,#111115);", "--dk-accent:var(--brand-color-accent,#8B5CF6);",
    "--dk-space-md:var(--brand-space-md,16px);", "--dk-radius-md:var(--brand-radius-md,8px);",
    "var(--brand-shadow-md, var(--dk-shadow))", "--dk-font-body:var(--brand-font-body,"]) assert.ok(html.includes(declaration), declaration);
});

test("typography and shared component rules consume the token layer without network font loads", () => {
  const html = renderShell([], { id: "tokens" }, {});
  assert.match(html, /--dk-font-heading:var\(--brand-font-heading,'Xolonium','Exo 2',system-ui,-apple-system,'Segoe UI',sans-serif\)/u);
  assert.match(html, /--dk-font-body:var\(--brand-font-body,'Exo 2',system-ui,-apple-system,'Segoe UI',sans-serif\)/u);
  assert.doesNotMatch(html, /@font-face|@import|<link|https?:\/\//u);
  for (const rule of ["background: var(--dk-surface)", "border: 1px solid var(--dk-border)",
    "background-color: var(--dk-surface-alt)", "background-color: var(--dk-surface-hover)",
    "fill: var(--dk-text)", "font-variant-numeric: tabular-nums", "position: sticky"]) assert.ok(stylesheet.includes(rule));
  assert.ok(stylesheet.includes(".dk-trend-up { color: var(--dk-success-fg); }"));
  assert.ok(stylesheet.includes(".dk-trend-down { color: var(--dk-danger-fg); }"));
  assert.ok(stylesheet.includes(".dk-trend-flat { color: var(--dk-neutral-fg); }"));
  assert.ok(stylesheet.includes(".dk-chart:not(:has(.dk-chart-series-1)) .dk-chart-series-0 { --dk-chart-series-color: var(--dk-accent); }"));
});

test("focus rings, distinct pressed states, reduced motion, and icon sizing remain available", () => {
  const css = stylesheet + interactiveStylesheet + controlsStylesheet;
  for (const selector of [".dk-th[data-sortable=\"true\"]:focus-visible", ".dk-pagination-button:focus-visible",
    ".dk-table-filter:focus-visible", ".dk-controls select:focus-visible", ".dk-legend-toggle:focus-visible"]) assert.ok(css.includes(selector));
  assert.match(css, /\[aria-pressed="true"\][^{]*\{[^}]*background: color-mix/u);
  assert.match(css, /\[aria-pressed="false"\][^{]*\{[^}]*background: var\(--dk-neutral-bg\)/u);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*transition: none/u);
  assert.match(css, /\.dk-icon \{[^}]*width: 1em; height: 1em; fill: currentColor; vertical-align: middle;/u);
  assert.match(css, /var\(--dk-focus-ring\)/u);
});

function luminance(hex: string): number {
  const channels = hex.slice(1).match(/../gu)!.map((channel) => {
    const value = parseInt(channel, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

for (const mode of ["light", "dark"] as BaseMode[]) {
  test(`${mode} default body/muted text and semantic foregrounds meet normal-text contrast`, () => {
    const theme = modes[mode];
    for (const [bg, fg] of [[theme.surface, theme.text], [theme.surface, theme.muted], [theme.alt, theme.muted],
      theme.success, theme.warning, theme.danger, theme.neutral]) {
      const [a, b] = [luminance(bg), luminance(fg)].sort((a, b) => b - a);
      assert.ok((a + 0.05) / (b + 0.05) >= 4.5, `${mode}: ${fg} on ${bg}`);
    }
  });
}
