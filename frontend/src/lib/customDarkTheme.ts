/**
 * Custom dark theme: three user-chosen colors drive CSS variables and
 * override common Tailwind dark: utilities when html.dark[data-custom-dark-theme="true"].
 */

export type CustomDarkThemeColors = {
  background: string;
  text: string;
  accent: string;
};

const STYLE_ID = "dict-custom-dark-theme-dynamic";

function parseHex(hex: string): { r: number; g: number; b: number } | null {
  const s = hex.trim().replace(/^#/, "");
  if (s.length === 3) {
    const r = parseInt(s[0] + s[0], 16);
    const g = parseInt(s[1] + s[1], 16);
    const b = parseInt(s[2] + s[2], 16);
    if ([r, g, b].some((n) => Number.isNaN(n))) return null;
    return { r, g, b };
  }
  if (s.length === 6) {
    const r = parseInt(s.slice(0, 2), 16);
    const g = parseInt(s.slice(2, 4), 16);
    const b = parseInt(s.slice(4, 6), 16);
    if ([r, g, b].some((n) => Number.isNaN(n))) return null;
    return { r, g, b };
  }
  return null;
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("")}`;
}

function mixHex(a: string, b: string, t: number): string {
  const A = parseHex(a);
  const B = parseHex(b);
  if (!A || !B) return a;
  const r = A.r + (B.r - A.r) * t;
  const g = A.g + (B.g - A.g) * t;
  const bl = A.b + (B.b - A.b) * t;
  return rgbToHex(r, g, bl);
}

function adjustBrightness(hex: string, amount: number): string {
  const c = parseHex(hex);
  if (!c) return hex;
  const f = 1 + amount;
  return rgbToHex(c.r * f, c.g * f, c.b * f);
}

function relativeLuminance(hex: string): number {
  const c = parseHex(hex);
  if (!c) return 0;
  const lin = [c.r, c.g, c.b].map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

/** Pick readable text on accent background */
function onAccentColor(accentHex: string): string {
  return relativeLuminance(accentHex) > 0.45 ? "#0f172a" : "#ffffff";
}

function cls(sel: string): string {
  return `.${sel.replace(/:/g, "\\:").replace(/\//g, "\\/")}`;
}

type Rule = { selectors: string[]; decls: Record<string, string> };

function buildRules(): Rule[] {
  const s = (c: string) => `html.dark[data-custom-dark-theme="true"] ${cls(c)}`;

  const textLike = [
    "dark:text-white",
    "dark:text-surface-50",
    "dark:text-surface-100",
    "dark:text-navy-100",
    "dark:text-navy-200",
    "dark:text-sky-100",
    "dark:text-sky-200",
  ];
  const textMuted = [
    "dark:text-surface-300",
    "dark:text-surface-400",
    "dark:text-surface-500",
    "dark:text-navy-300",
    "dark:text-navy-400",
    "dark:text-navy-500",
  ];
  const textBody = ["dark:text-navy-600", "dark:text-navy-700", "dark:text-navy-800", "dark:text-navy-900"];

  const rules: Rule[] = [
    {
      selectors: ["html.dark[data-custom-dark-theme=\"true\"] body", 'html.dark[data-custom-dark-theme="true"] #root'],
      decls: {
        "background-color": "var(--ct-bg) !important",
        color: "var(--ct-fg) !important",
      },
    },
    {
      selectors: ['html.dark[data-custom-dark-theme="true"] .bg-mesh'],
      decls: {
        "background-color": "var(--ct-bg) !important",
        "background-image": "none !important",
      },
    },
    {
      selectors: [
        s("dark:bg-navy-950"),
        s("dark:bg-surface-950"),
        s("dark:bg-slate-950"),
      ],
      decls: { "background-color": "var(--ct-bg) !important" },
    },
    {
      selectors: [
        'html.dark[data-custom-dark-theme="true"] .glass-panel',
        'html.dark[data-custom-dark-theme="true"] .glass-card',
      ],
      decls: {
        "background-color": "color-mix(in srgb, var(--ct-surface-1) 72%, transparent) !important",
        "border-color": "var(--ct-border) !important",
      },
    },
    {
      selectors: [s("dark:bg-navy-900"), s("dark:bg-surface-900"), s("dark:bg-slate-900")],
      decls: { "background-color": "var(--ct-surface-1) !important" },
    },
    {
      selectors: [
        s("dark:bg-navy-900/50"),
        s("dark:bg-surface-900/50"),
        s("dark:bg-navy-800/50"),
        s("dark:bg-surface-800/50"),
      ],
      decls: { "background-color": "color-mix(in srgb, var(--ct-surface-1) 85%, transparent) !important" },
    },
    {
      selectors: [s("dark:bg-navy-800"), s("dark:bg-surface-800"), s("dark:bg-slate-800")],
      decls: { "background-color": "var(--ct-surface-2) !important" },
    },
    {
      selectors: [s("dark:bg-navy-700"), s("dark:bg-surface-700"), s("dark:bg-slate-700")],
      decls: { "background-color": "var(--ct-surface-3) !important" },
    },
    {
      selectors: [
        s("dark:hover:bg-navy-700"),
        s("dark:hover:bg-surface-700"),
        s("dark:hover:bg-navy-800"),
        s("dark:hover:bg-surface-800"),
        s("dark:group-hover:bg-surface-800"),
      ],
      decls: { "background-color": "var(--ct-surface-3) !important" },
    },
    {
      selectors: [s("dark:hover:bg-navy-600"), s("dark:hover:bg-surface-600")],
      decls: { "background-color": "var(--ct-surface-3) !important" },
    },
    {
      selectors: [s("dark:hover:bg-navy-500"), s("dark:hover:bg-surface-500")],
      decls: { "background-color": "var(--ct-accent) !important" },
    },
    {
      selectors: [
        s("bg-navy-600"),
        s("dark:bg-navy-600"),
        s("bg-navy-500"),
        s("dark:bg-navy-500"),
        s("dark:bg-brand-500"),
        s("dark:bg-brand-600"),
        s("bg-brand-600"),
        s("bg-brand-500"),
        s("hover:bg-brand-700"),
        s("dark:hover:bg-brand-600"),
        s("dark:hover:bg-brand-500"),
      ],
      decls: {
        "background-color": "var(--ct-accent) !important",
        color: "var(--ct-on-accent) !important",
      },
    },
    {
      selectors: [s("dark:bg-brand-400/10"), s("dark:bg-brand-500/10"), s("dark:bg-brand-500/20")],
      decls: {
        "background-color": "color-mix(in srgb, var(--ct-accent) 18%, transparent) !important",
        color: "var(--ct-accent) !important",
      },
    },
    {
      selectors: [s("dark:text-brand-400"), s("dark:text-brand-500"), s("text-brand-600"), s("dark:text-brand-600")],
      decls: { color: "var(--ct-accent) !important" },
    },
    {
      selectors: [s("dark:border-navy-600"), s("dark:border-navy-700"), s("dark:border-surface-600"), s("dark:border-surface-700")],
      decls: { "border-color": "var(--ct-border) !important" },
    },
    {
      selectors: [s("dark:divide-navy-700"), s("dark:divide-surface-700")],
      decls: { "border-color": "var(--ct-border) !important" },
    },
    {
      selectors: [s("dark:placeholder-navy-500"), s("dark:placeholder-surface-500")],
      decls: { color: "var(--ct-muted-2) !important" },
    },
  ];

  rules.push({
    selectors: textLike.map((c) => s(c)),
    decls: { color: "var(--ct-fg) !important" },
  });
  rules.push({
    selectors: textMuted.map((c) => s(c)),
    decls: { color: "var(--ct-muted) !important" },
  });
  rules.push({
    selectors: textBody.map((c) => s(c)),
    decls: { color: "var(--ct-muted) !important" },
  });

  return rules;
}

let cachedRules: Rule[] | null = null;
function getRules(): Rule[] {
  if (!cachedRules) cachedRules = buildRules();
  return cachedRules;
}

export function buildCustomDarkThemeStylesheet(colors: CustomDarkThemeColors): string {
  const { background: bg, text: fg, accent } = colors;
  const surface1 = mixHex(bg, fg, 0.07);
  const surface2 = mixHex(bg, fg, 0.11);
  const surface3 = mixHex(bg, fg, 0.16);
  const border = mixHex(bg, fg, 0.22);
  const muted = mixHex(bg, fg, 0.62);
  const muted2 = mixHex(bg, fg, 0.45);
  const accentHover = adjustBrightness(accent, -0.12);
  const onAccent = onAccentColor(accent);

  const vars = `
html.dark[data-custom-dark-theme="true"] {
  --ct-bg: ${bg};
  --ct-fg: ${fg};
  --ct-accent: ${accent};
  --ct-accent-hover: ${accentHover};
  --ct-on-accent: ${onAccent};
  --ct-surface-1: ${surface1};
  --ct-surface-2: ${surface2};
  --ct-surface-3: ${surface3};
  --ct-border: ${border};
  --ct-muted: ${muted};
  --ct-muted-2: ${muted2};
}
`.trim();

  const parts: string[] = [vars];
  for (const rule of getRules()) {
    const body = Object.entries(rule.decls)
      .map(([k, v]) => `  ${k}: ${v};`)
      .join("\n");
    const selector = rule.selectors.join(",\n");
    parts.push(`${selector} {\n${body}\n}`);
  }

  return parts.join("\n\n");
}

export function injectCustomDarkThemeStyles(colors: CustomDarkThemeColors | null): void {
  let el = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!colors) {
    el?.remove();
    document.documentElement.removeAttribute("data-custom-dark-theme");
    return;
  }

  if (!el) {
    el = document.createElement("style");
    el.id = STYLE_ID;
    document.head.appendChild(el);
  }
  el.textContent = buildCustomDarkThemeStylesheet(colors);
  document.documentElement.setAttribute("data-custom-dark-theme", "true");
}

export const DEFAULT_CUSTOM_DARK_COLORS: CustomDarkThemeColors = {
  background: "#0f172a",
  text: "#e2e8f0",
  accent: "#6366f1",
};

export function normalizeHex(input: string, fallback: string): string {
  const p = parseHex(input);
  if (!p) return fallback;
  return rgbToHex(p.r, p.g, p.b);
}
