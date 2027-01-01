/**
 * Theme and typography registries shared between the Settings UI, themes CSS,
 * and lazy Shiki code highlighter.
 *
 * @typedef {Object} ThemeDefinition
 * @property {string} id
 * @property {string} label
 * @property {"system" | "light" | "dark"} appearance
 * @property {string} shikiTheme
 */

/** @type {readonly ThemeDefinition[]} */
export const THEMES = Object.freeze([
  { id: "system", label: "System", appearance: "system", shikiTheme: "github-light" },
  { id: "github-light", label: "GitHub Light", appearance: "light", shikiTheme: "github-light" },
  { id: "github-dark", label: "GitHub Dark", appearance: "dark", shikiTheme: "github-dark" },
  { id: "nord", label: "Nord", appearance: "dark", shikiTheme: "nord" },
  { id: "dracula", label: "Dracula", appearance: "dark", shikiTheme: "dracula" },
  { id: "tokyo-night", label: "Tokyo Night", appearance: "dark", shikiTheme: "tokyo-night" },
  { id: "solarized-light", label: "Solarized Light", appearance: "light", shikiTheme: "solarized-light" },
  { id: "sepia", label: "Sepia", appearance: "light", shikiTheme: "solarized-light" },
]);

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
  return THEME_BY_ID.get(id) ?? THEMES[0];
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
 * override, and OS dark-mode preference.
 * @param {string} themeId
 * @param {string} codeTheme
 * @param {boolean} prefersDark
 * @returns {string}
 */
export function resolveShikiTheme(themeId, codeTheme, prefersDark) {
  if (codeTheme && codeTheme !== "auto" && CODE_THEME_IDS.has(codeTheme)) {
    return codeTheme;
  }
  const theme = getTheme(themeId);
  if (theme.id === "system") {
    return prefersDark ? "github-dark" : "github-light";
  }
  return theme.shikiTheme;
}
