import {
  DEFAULT_THEME_ID,
  getDocWidthCss,
  getFontCss,
  getTheme,
  isValidCodeTheme,
  resolveThemeVariant,
} from "../themes/registry.js";

const THEME_STORAGE_KEY = "prevu.theme";
const VARIANT_STORAGE_KEY = "prevu.themeVariant";
const FAVORITES_STORAGE_KEY = "prevu.favoriteThemes";

/**
 * Default settings mirrored from internal/settings.DefaultSettings().
 * @type {import("../services/backend.js").AppSettings}
 */
export const DEFAULT_SETTINGS = Object.freeze({
  version: 1,
  theme: DEFAULT_THEME_ID,
  font: "sans",
  fontSize: 15,
  lineHeight: 1.7,
  docWidth: "medium",
  codeTheme: "auto",
  lineNumbers: false,
  lineWrap: false,
  sidebarOpen: true,
  outlineOpen: true,
  autoRefresh: true,
  restoreScroll: true,
  openLastFile: false,
  zoom: 100,
});

function clampNumber(value, min, max, fallback) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

function safeStorage() {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

/**
 * Reads the persisted theme & variant from localStorage.
 * @returns {{ theme: string | null, variant: "dark" | "light" | null }}
 */
export function loadThemeFromStorage() {
  const storage = safeStorage();
  if (!storage) {
    return { theme: null, variant: null };
  }
  const rawTheme = storage.getItem(THEME_STORAGE_KEY);
  const rawVariant = storage.getItem(VARIANT_STORAGE_KEY);
  const theme = rawTheme ? getTheme(rawTheme).id : null;
  const variant =
    rawVariant === "light" || rawVariant === "dark" ? rawVariant : null;
  return { theme, variant };
}

/**
 * Persists the selected theme ID and variant to localStorage.
 * @param {string} themeId
 * @param {"dark" | "light"} [variant]
 */
export function saveThemeToStorage(themeId, variant) {
  const storage = safeStorage();
  if (!storage) {
    return;
  }
  const theme = getTheme(themeId);
  const resolvedVariant = resolveThemeVariant(theme.id, variant);
  storage.setItem(THEME_STORAGE_KEY, theme.id);
  storage.setItem(VARIANT_STORAGE_KEY, resolvedVariant);
}

/**
 * Reads favorite theme IDs from localStorage.
 * @returns {string[]}
 */
export function loadFavoriteThemes() {
  const storage = safeStorage();
  if (!storage) {
    return [];
  }
  try {
    const raw = storage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    const seen = new Set();
    const result = [];
    for (const id of parsed) {
      if (typeof id === "string" && getTheme(id).id === id && !seen.has(id)) {
        seen.add(id);
        result.push(id);
      }
    }
    return result;
  } catch {
    return [];
  }
}

/**
 * Persists favorite theme IDs to localStorage.
 * @param {string[]} ids
 */
export function saveFavoriteThemes(ids) {
  const storage = safeStorage();
  if (!storage) {
    return;
  }
  const clean = Array.isArray(ids)
    ? [...new Set(ids.filter((id) => typeof id === "string" && getTheme(id).id === id))]
    : [];
  storage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(clean));
}

/**
 * Normalizes a partial settings object against defaults and valid bounds.
 * @param {Partial<import("../services/backend.js").AppSettings>} [raw]
 * @returns {import("../services/backend.js").AppSettings}
 */
export function normalizeSettings(raw = {}) {
  const input = raw && typeof raw === "object" ? raw : {};
  const theme = getTheme(input.theme).id;
  const font =
    input.font === "sans" || input.font === "serif" || input.font === "mono"
      ? input.font
      : DEFAULT_SETTINGS.font;
  const docWidth =
    input.docWidth === "narrow" ||
    input.docWidth === "medium" ||
    input.docWidth === "wide" ||
    input.docWidth === "full"
      ? input.docWidth
      : DEFAULT_SETTINGS.docWidth;
  const codeTheme = isValidCodeTheme(input.codeTheme)
    ? input.codeTheme
    : DEFAULT_SETTINGS.codeTheme;

  const fontSize = Math.round(
    clampNumber(input.fontSize, 12, 24, DEFAULT_SETTINGS.fontSize),
  );
  const lineHeight =
    Math.round(
      clampNumber(input.lineHeight, 1.2, 2.2, DEFAULT_SETTINGS.lineHeight) * 10,
    ) / 10;
  const zoom = Math.round(
    clampNumber(input.zoom, 50, 200, DEFAULT_SETTINGS.zoom),
  );

  return {
    version: 1,
    theme,
    font,
    fontSize,
    lineHeight,
    docWidth,
    codeTheme,
    lineNumbers:
      typeof input.lineNumbers === "boolean"
        ? input.lineNumbers
        : DEFAULT_SETTINGS.lineNumbers,
    lineWrap:
      typeof input.lineWrap === "boolean"
        ? input.lineWrap
        : DEFAULT_SETTINGS.lineWrap,
    sidebarOpen:
      typeof input.sidebarOpen === "boolean"
        ? input.sidebarOpen
        : DEFAULT_SETTINGS.sidebarOpen,
    outlineOpen:
      typeof input.outlineOpen === "boolean"
        ? input.outlineOpen
        : DEFAULT_SETTINGS.outlineOpen,
    autoRefresh:
      typeof input.autoRefresh === "boolean"
        ? input.autoRefresh
        : DEFAULT_SETTINGS.autoRefresh,
    restoreScroll:
      typeof input.restoreScroll === "boolean"
        ? input.restoreScroll
        : DEFAULT_SETTINGS.restoreScroll,
    openLastFile:
      typeof input.openLastFile === "boolean"
        ? input.openLastFile
        : DEFAULT_SETTINGS.openLastFile,
    zoom,
  };
}

/**
 * Applies theme, variant, and document typography CSS variables to <html>.
 * @param {import("../services/backend.js").AppSettings} settings
 * @param {HTMLElement | null} [root]
 * @param {{ theme?: string, variant?: "dark" | "light" } | null} [override]
 */
export function applySettingsToDocument(
  settings,
  root = typeof document !== "undefined" ? document.documentElement : null,
  override = null,
) {
  if (!root) {
    return;
  }
  const normalized = normalizeSettings(settings);
  const activeTheme = override?.theme
    ? getTheme(override.theme).id
    : normalized.theme;
  const activeVariant = resolveThemeVariant(activeTheme, override?.variant);
  root.setAttribute("data-theme", activeTheme);
  root.setAttribute("data-variant", activeVariant);
  root.style.setProperty("--md-font-family", getFontCss(normalized.font));
  root.style.setProperty(
    "--md-font-size",
    `${((normalized.fontSize * normalized.zoom) / 100).toFixed(2)}px`,
  );
  root.style.setProperty("--md-line-height", String(normalized.lineHeight));
  root.style.setProperty("--md-max-width", getDocWidthCss(normalized.docWidth));
}
