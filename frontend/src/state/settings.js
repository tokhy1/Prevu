import {
  getDocWidthCss,
  getFontCss,
  getTheme,
  isValidCodeTheme,
} from "../themes/registry.js";

/**
 * Default settings mirrored from internal/settings.DefaultSettings().
 * @type {import("../services/backend.js").AppSettings}
 */
export const DEFAULT_SETTINGS = Object.freeze({
  version: 1,
  theme: "system",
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
 * Applies theme and document typography CSS variables to <html> immediately.
 * @param {import("../services/backend.js").AppSettings} settings
 * @param {HTMLElement | null} [root]
 */
export function applySettingsToDocument(
  settings,
  root = typeof document !== "undefined" ? document.documentElement : null,
) {
  if (!root) {
    return;
  }
  const normalized = normalizeSettings(settings);
  root.setAttribute("data-theme", normalized.theme);
  root.style.setProperty("--md-font-family", getFontCss(normalized.font));
  root.style.setProperty(
    "--md-font-size",
    `${((normalized.fontSize * normalized.zoom) / 100).toFixed(2)}px`,
  );
  root.style.setProperty("--md-line-height", String(normalized.lineHeight));
  root.style.setProperty("--md-max-width", getDocWidthCss(normalized.docWidth));
}
