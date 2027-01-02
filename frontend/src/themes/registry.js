/**
 * Theme Studio registry: 12 curated themes organized into 4 categories,
 * plus shared typography and Shiki code-theme registries.
 *
 * @typedef {"gen-z-creative" | "modern-minimal" | "futuristic-ai" | "colorful-aesthetic"} ThemeCategoryId
 *
 * @typedef {Object} ThemeCategory
 * @property {ThemeCategoryId} id
 * @property {string} label
 * @property {string} shortLabel
 * @property {string} tagline
 *
 * @typedef {Object} ThemeSwatch
 * @property {string} bg
 * @property {string} surface
 * @property {string} accent
 * @property {string} text
 * @property {string} gradient
 *
 * @typedef {Object} ThemeDefinition
 * @property {string} id
 * @property {string} label
 * @property {ThemeCategoryId} category
 * @property {string} description
 * @property {readonly string[]} tags
 * @property {readonly ("dark" | "light")[]} variants
 * @property {"dark" | "light"} defaultVariant
 * @property {{ dark?: string, light?: string }} shikiTheme
 * @property {{ dark?: ThemeSwatch, light?: ThemeSwatch }} swatches
 */

/** @type {readonly ThemeCategory[]} */
export const THEME_CATEGORIES = Object.freeze([
  {
    id: "gen-z-creative",
    label: "GEN Z & CREATIVE",
    shortLabel: "Gen Z & Creative",
    tagline: "High-voltage palettes built to stand out",
  },
  {
    id: "modern-minimal",
    label: "MODERN & MINIMAL",
    shortLabel: "Modern & Minimal",
    tagline: "Sharp grids, calm contrast, zero clutter",
  },
  {
    id: "futuristic-ai",
    label: "FUTURISTIC & AI",
    shortLabel: "Futuristic & AI",
    tagline: "Neural glows, aurora sweeps, translucent depth",
  },
  {
    id: "colorful-aesthetic",
    label: "COLORFUL & AESTHETIC",
    shortLabel: "Colorful & Aesthetic",
    tagline: "Expressive moods from soft pastel to retro neon",
  },
]);

/** @type {readonly ThemeDefinition[]} */
export const THEMES = Object.freeze([
  // GEN Z & CREATIVE
  {
    id: "acid-green",
    label: "Acid Green",
    category: "gen-z-creative",
    description: "Electric lime voltage over obsidian editorial ink.",
    tags: ["lime", "neon", "brutalist", "creative", "bold"],
    variants: ["dark", "light"],
    defaultVariant: "dark",
    shikiTheme: { dark: "tokyo-night", light: "github-light" },
    swatches: {
      dark: {
        bg: "#090b09",
        surface: "#121712",
        accent: "#b8ff2c",
        text: "#eef7dc",
        gradient: "linear-gradient(135deg, #b8ff2c 0%, #39e58c 45%, #090b09 100%)",
      },
      light: {
        bg: "#f5f9e8",
        surface: "#ffffff",
        accent: "#5b8e00",
        text: "#151f08",
        gradient: "linear-gradient(135deg, #d7ff6e 0%, #9ce83c 55%, #f5f9e8 100%)",
      },
    },
  },
  {
    id: "cyberpunk",
    label: "Cyberpunk",
    category: "gen-z-creative",
    description: "Hot magenta signals and cyan terminals on midnight asphalt.",
    tags: ["neon", "magenta", "cyan", "sci-fi", "night"],
    variants: ["dark"],
    defaultVariant: "dark",
    shikiTheme: { dark: "dracula" },
    swatches: {
      dark: {
        bg: "#090612",
        surface: "#130d24",
        accent: "#ff2a85",
        text: "#f7ecff",
        gradient: "linear-gradient(135deg, #ff2a85 0%, #00f0ff 55%, #130d24 100%)",
      },
    },
  },
  {
    id: "y2k-chrome",
    label: "Y2K Chrome",
    category: "gen-z-creative",
    description: "Liquid silver sheen, sky chrome accents, glossy nostalgia.",
    tags: ["silver", "chrome", "retro", "y2k", "blue", "glossy"],
    variants: ["light", "dark"],
    defaultVariant: "light",
    shikiTheme: { light: "github-light", dark: "nord" },
    swatches: {
      light: {
        bg: "#e9eef7",
        surface: "#f8faff",
        accent: "#2d6cdf",
        text: "#182235",
        gradient: "linear-gradient(135deg, #c9d6f0 0%, #8eb8ff 45%, #f7d6f5 100%)",
      },
      dark: {
        bg: "#121722",
        surface: "#1a2232",
        accent: "#88c0ff",
        text: "#e9f0ff",
        gradient: "linear-gradient(135deg, #5d7ea8 0%, #88c0ff 50%, #c8a2ff 100%)",
      },
    },
  },

  // MODERN & MINIMAL
  {
    id: "linear-dark",
    label: "Linear Dark",
    category: "modern-minimal",
    description: "Razor-sharp slate surfaces with signature indigo precision.",
    tags: ["minimal", "indigo", "saas", "clean", "product", "default"],
    variants: ["dark", "light"],
    defaultVariant: "dark",
    shikiTheme: { dark: "tokyo-night", light: "github-light" },
    swatches: {
      dark: {
        bg: "#0b0c10",
        surface: "#13151b",
        accent: "#5e6ad2",
        text: "#f0f2f7",
        gradient: "linear-gradient(135deg, #5e6ad2 0%, #8b95f6 45%, #13151b 100%)",
      },
      light: {
        bg: "#f6f7fb",
        surface: "#ffffff",
        accent: "#4c58c5",
        text: "#161922",
        gradient: "linear-gradient(135deg, #e0e3fb 0%, #a5aef7 50%, #f6f7fb 100%)",
      },
    },
  },
  {
    id: "vercel-mono",
    label: "Vercel Mono",
    category: "modern-minimal",
    description: "Stark monochrome contrast engineered for pure focus.",
    tags: ["monochrome", "black", "white", "minimal", "developer"],
    variants: ["dark", "light"],
    defaultVariant: "dark",
    shikiTheme: { dark: "github-dark", light: "github-light" },
    swatches: {
      dark: {
        bg: "#000000",
        surface: "#0e0e0e",
        accent: "#ffffff",
        text: "#ededed",
        gradient: "linear-gradient(135deg, #2b2b2b 0%, #525252 50%, #000000 100%)",
      },
      light: {
        bg: "#fafafa",
        surface: "#ffffff",
        accent: "#111111",
        text: "#111111",
        gradient: "linear-gradient(135deg, #e5e5e5 0%, #c8c8c8 50%, #fafafa 100%)",
      },
    },
  },
  {
    id: "soft-luxury",
    label: "Soft Luxury",
    category: "modern-minimal",
    description: "Warm alabaster paper, champagne stone, and espresso ink.",
    tags: ["warm", "cream", "luxury", "editorial", "calm", "serif"],
    variants: ["light", "dark"],
    defaultVariant: "light",
    shikiTheme: { light: "solarized-light", dark: "dracula" },
    swatches: {
      light: {
        bg: "#f5f0e8",
        surface: "#fcfaf6",
        accent: "#9c7a4c",
        text: "#2c241b",
        gradient: "linear-gradient(135deg, #e8dcc8 0%, #c9ab80 55%, #fcfaf6 100%)",
      },
      dark: {
        bg: "#171310",
        surface: "#211c17",
        accent: "#d1b07b",
        text: "#f3ece1",
        gradient: "linear-gradient(135deg, #4b3a28 0%, #a58454 50%, #171310 100%)",
      },
    },
  },

  // FUTURISTIC & AI
  {
    id: "ai-future",
    label: "AI Future",
    category: "futuristic-ai",
    description: "Neural violet meets cool optical cyan for modern research.",
    tags: ["ai", "violet", "cyan", "neural", "future", "gradient"],
    variants: ["dark", "light"],
    defaultVariant: "dark",
    shikiTheme: { dark: "tokyo-night", light: "github-light" },
    swatches: {
      dark: {
        bg: "#080914",
        surface: "#111328",
        accent: "#8b5cf6",
        text: "#eef0ff",
        gradient: "linear-gradient(135deg, #8b5cf6 0%, #06b6d4 55%, #080914 100%)",
      },
      light: {
        bg: "#f4f3ff",
        surface: "#ffffff",
        accent: "#6d28d9",
        text: "#181533",
        gradient: "linear-gradient(135deg, #ddd6fe 0%, #a5f3fc 60%, #f4f3ff 100%)",
      },
    },
  },
  {
    id: "aurora",
    label: "Aurora",
    category: "futuristic-ai",
    description: "Polar emerald and electric sky ribbons drifting in deep dusk.",
    tags: ["aurora", "teal", "emerald", "sky", "atmospheric"],
    variants: ["dark", "light"],
    defaultVariant: "dark",
    shikiTheme: { dark: "nord", light: "github-light" },
    swatches: {
      dark: {
        bg: "#071318",
        surface: "#0d2028",
        accent: "#2dd4bf",
        text: "#e6faf8",
        gradient: "linear-gradient(135deg, #2dd4bf 0%, #38bdf8 48%, #a78bfa 100%)",
      },
      light: {
        bg: "#edf9f8",
        surface: "#f9ffff",
        accent: "#0f766e",
        text: "#102a2e",
        gradient: "linear-gradient(135deg, #99f6e4 0%, #bae6fd 55%, #ddd6fe 100%)",
      },
    },
  },
  {
    id: "glassmorphism",
    label: "Glassmorphism",
    category: "futuristic-ai",
    description: "Frosted translucent panes layered over ambient iris mist.",
    tags: ["glass", "frost", "blur", "modern", "ui"],
    variants: ["dark", "light"],
    defaultVariant: "dark",
    shikiTheme: { dark: "tokyo-night", light: "github-light" },
    swatches: {
      dark: {
        bg: "#0d1224",
        surface: "#18203a",
        accent: "#60a5fa",
        text: "#eff5ff",
        gradient: "linear-gradient(135deg, #3b82f6 0%, #a78bfa 50%, #ec4899 100%)",
      },
      light: {
        bg: "#edf2ff",
        surface: "#ffffff",
        accent: "#4f46e5",
        text: "#1b2140",
        gradient: "linear-gradient(135deg, #c7d2fe 0%, #e9d5ff 52%, #fbcfe8 100%)",
      },
    },
  },

  // COLORFUL & AESTHETIC
  {
    id: "pastel-dream",
    label: "Pastel Dream",
    category: "colorful-aesthetic",
    description: "Cotton-candy blush, lavender milk, and gentle contrast.",
    tags: ["pastel", "pink", "lavender", "soft", "cute", "aesthetic"],
    variants: ["light", "dark"],
    defaultVariant: "light",
    shikiTheme: { light: "github-light", dark: "dracula" },
    swatches: {
      light: {
        bg: "#fcf4f8",
        surface: "#fffafd",
        accent: "#c05aa3",
        text: "#352138",
        gradient: "linear-gradient(135deg, #ffd6e8 0%, #e4d4ff 50%, #ccefff 100%)",
      },
      dark: {
        bg: "#1b1420",
        surface: "#261c2e",
        accent: "#f2a7da",
        text: "#f8edf6",
        gradient: "linear-gradient(135deg, #7c4d7a 0%, #8c78d6 50%, #3a5b7c 100%)",
      },
    },
  },
  {
    id: "synthwave",
    label: "Synthwave",
    category: "colorful-aesthetic",
    description: "Sunset coral, laser violet, and warm retro-futurist horizon.",
    tags: ["retro", "sunset", "purple", "80s", "neon", "vaporwave"],
    variants: ["dark"],
    defaultVariant: "dark",
    shikiTheme: { dark: "dracula" },
    swatches: {
      dark: {
        bg: "#180d29",
        surface: "#24143b",
        accent: "#ff6ac1",
        text: "#fdf1ff",
        gradient: "linear-gradient(135deg, #ff6ac1 0%, #ff9f43 45%, #7c3aed 100%)",
      },
    },
  },
  {
    id: "forest",
    label: "Forest",
    category: "colorful-aesthetic",
    description: "Deep pine canopy, moss notes, and calm botanical readability.",
    tags: ["green", "nature", "pine", "calm", "organic", "botanical"],
    variants: ["dark", "light"],
    defaultVariant: "dark",
    shikiTheme: { dark: "nord", light: "solarized-light" },
    swatches: {
      dark: {
        bg: "#0d1612",
        surface: "#15231c",
        accent: "#52c48c",
        text: "#e6f2ea",
        gradient: "linear-gradient(135deg, #1b4332 0%, #40916c 55%, #74c69d 100%)",
      },
      light: {
        bg: "#f0f5ef",
        surface: "#fbfdf9",
        accent: "#2d6a4f",
        text: "#182b20",
        gradient: "linear-gradient(135deg, #d8f3dc 0%, #95d5b2 55%, #f0f5ef 100%)",
      },
    },
  },
]);

export const DEFAULT_THEME_ID = "linear-dark";

export const CODE_THEMES = Object.freeze([
  { id: "auto", label: "Match app theme" },
  { id: "github-light", label: "GitHub Light" },
  { id: "github-dark", label: "GitHub Dark" },
  { id: "nord", label: "Nord" },
  { id: "dracula", label: "Dracula" },
  { id: "tokyo-night", label: "Tokyo Night" },
  { id: "solarized-light", label: "Solarized Light" },
]);

export const FONTS = Object.freeze([
  { id: "sans", label: "System Sans", cssVar: "var(--app-font-ui)" },
  { id: "serif", label: "Serif", cssVar: "var(--app-font-serif)" },
  { id: "mono", label: "Monospace", cssVar: "var(--app-font-mono)" },
]);

export const DOC_WIDTHS = Object.freeze([
  { id: "narrow", label: "Narrow (680px)", cssValue: "680px" },
  { id: "medium", label: "Medium (820px)", cssValue: "820px" },
  { id: "wide", label: "Wide (1040px)", cssValue: "1040px" },
  { id: "full", label: "Full width", cssValue: "100%" },
]);

const THEME_BY_ID = new Map(THEMES.map((theme) => [theme.id, theme]));
const CODE_THEME_IDS = new Set(CODE_THEMES.map((theme) => theme.id));
const FONT_BY_ID = new Map(FONTS.map((font) => [font.id, font]));
const WIDTH_BY_ID = new Map(DOC_WIDTHS.map((width) => [width.id, width]));

export function getTheme(id) {
  return THEME_BY_ID.get(id) ?? THEME_BY_ID.get(DEFAULT_THEME_ID);
}

/**
 * Normalizes a requested variant against the theme's supported variants.
 * @param {string} themeId
 * @param {string} [requestedVariant]
 * @returns {"dark" | "light"}
 */
export function resolveThemeVariant(themeId, requestedVariant) {
  const theme = getTheme(themeId);
  if (requestedVariant && theme.variants.includes(requestedVariant)) {
    return requestedVariant;
  }
  return theme.defaultVariant;
}

export function getThemeSwatch(themeId, requestedVariant) {
  const theme = getTheme(themeId);
  const variant = resolveThemeVariant(theme.id, requestedVariant);
  return theme.swatches[variant] ?? theme.swatches[theme.defaultVariant];
}

export function isValidCodeTheme(id) {
  return CODE_THEME_IDS.has(id);
}

export function getFontCss(id) {
  return (FONT_BY_ID.get(id) ?? FONTS[0]).cssVar;
}

export function getDocWidthCss(id) {
  return (WIDTH_BY_ID.get(id) ?? DOC_WIDTHS[1]).cssValue;
}

/**
 * Resolves the effective Shiki theme ID for the current app theme, codeTheme
 * override, and active variant.
 * @param {string} themeId
 * @param {string} codeTheme
 * @param {boolean} prefersDark
 * @param {"dark" | "light"} [variant]
 * @returns {string}
 */
export function resolveShikiTheme(themeId, codeTheme, prefersDark, variant) {
  if (codeTheme && codeTheme !== "auto" && CODE_THEME_IDS.has(codeTheme)) {
    return codeTheme;
  }
  const theme = getTheme(themeId);
  const resolvedVariant =
    variant && theme.variants.includes(variant)
      ? variant
      : theme.variants.length > 1
        ? prefersDark && theme.variants.includes("dark")
          ? theme.defaultVariant
          : theme.defaultVariant
        : theme.defaultVariant;
  return (
    theme.shikiTheme[resolvedVariant] ??
    theme.shikiTheme[theme.defaultVariant] ??
    "github-dark"
  );
}
