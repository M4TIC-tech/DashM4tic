import type { BaseMode } from "@m4tic/core";

const light = {
  bg: "#F7F7F9", surface: "#FFFFFF", "surface-alt": "#FAFAFD", "surface-hover": "#EEEEF3",
  border: "#DCDCE3", text: "#09090B", "text-muted": "#686873", "focus-ring": "rgba(139,92,246,0.4)",
  "success-bg": "#DCFFE0", "success-fg": "#155E2A", "warning-bg": "#FFF4D6", "warning-fg": "#8A6100",
  "danger-bg": "#FFD9D9", "danger-fg": "#8A0E0E", "neutral-bg": "#EEEEF3", "neutral-fg": "#686873",
  shadow: "0 1px 3px rgba(9,9,11,0.06), 0 1px 2px rgba(9,9,11,0.04)",
  "shadow-hover": "0 4px 12px rgba(9,9,11,0.08)",
};

const dark: typeof light = {
  bg: "#09090B", surface: "#111115", "surface-alt": "#18181D", "surface-hover": "#1E1E24",
  border: "#2A2A31", text: "#F7F7F9", "text-muted": "#9A9AA6", "focus-ring": "rgba(198,168,255,0.6)",
  "success-bg": "#103A1E", "success-fg": "#88E89F", "warning-bg": "#3E2C06", "warning-fg": "#FFD76B",
  "danger-bg": "#3E0F0F", "danger-fg": "#FF8A8A", "neutral-bg": "#1E1E24", "neutral-fg": "#9A9AA6",
  shadow: "0 1px 3px rgba(0,0,0,0.3), 0 1px 2px rgba(0,0,0,0.2)",
  "shadow-hover": "0 4px 12px rgba(0,0,0,0.4)",
};

const brandRoles: Record<string, string> = {
  bg: "background", surface: "surface", "surface-hover": "hover", border: "border",
  text: "text", "text-muted": "muted", "danger-fg": "danger",
};

/** Large semantic fills are mode-independent; emitted with polar styles when needed. */
export const semanticFillTokens = ":root{--dk-fill-success:#CCFF33;--dk-fill-warning:#FF9900;" +
  "--dk-fill-danger:#FF3333;--dk-fill-accent:var(--dk-accent, #8B5CF6);--dk-fill-neutral:#9A9AA6;}";

/** Defaults are renderer-owned; every matching brand role retains precedence. */
export function designTokens(mode: BaseMode = "light"): string {
  // Emit only known CSS literals, even if a JavaScript caller bypasses TypeScript.
  const selectedMode = mode === "dark" ? "dark" : "light";
  const values = { ...(selectedMode === "dark" ? dark : light), accent: "#8B5CF6",
    "accent-strong": "#7440DC", "accent-soft": "#C6A8FF" };
  const colors = Object.entries(values).map(([name, value]) => {
    const role = name === "accent" ? "accent" : brandRoles[name];
    return `--dk-${name}:${role ? `var(--brand-color-${role},${value})` : value};`;
  }).join("");
  const series = ["#8B5CF6", "#00FFFF", "#FF00CC", "#FF9900", "#CCFF33", "#FFFA1C", "#C6A8FF", "#7440DC"]
    .map((color, index) => `--dk-series-${index}:${color};`).join("");
  const spacing = Object.entries({ xs: "4px", sm: "8px", md: "16px", lg: "24px" })
    .map(([key, fallback]) => `--dk-space-${key}:var(--brand-space-${key},${fallback});`).join("");
  const radius = Object.entries({ sm: "6px", md: "8px", lg: "12px" })
    .map(([key, fallback]) => `--dk-radius-${key}:var(--brand-radius-${key},${fallback});`).join("");
  return `:root{color-scheme:${selectedMode};${colors}${series}${spacing}${radius}` +
    `--dk-font-heading:var(--brand-font-heading,'Xolonium','Exo 2',system-ui,-apple-system,'Segoe UI',sans-serif);` +
    `--dk-font-body:var(--brand-font-body,'Exo 2',system-ui,-apple-system,'Segoe UI',sans-serif);}`;
}
