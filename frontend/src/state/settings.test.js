import { beforeEach, describe, expect, it } from "vitest";
import {
  applySettingsToDocument,
  DEFAULT_SETTINGS,
  loadFavoriteThemes,
  loadThemeFromStorage,
  normalizeSettings,
  saveFavoriteThemes,
  saveThemeToStorage,
} from "./settings.js";

beforeEach(() => {
  localStorage.clear();
});

describe("settings helpers", () => {
  it("normalizes and clamps invalid settings to safe values", () => {
    const normalized = normalizeSettings({
      theme: "missing",
      font: "comic",
      fontSize: 99,
      lineHeight: 0.4,
      docWidth: "enormous",
      codeTheme: "nope",
      zoom: 15,
      lineNumbers: true,
      openLastFile: true,
    });

    expect(normalized).toEqual({
      ...DEFAULT_SETTINGS,
      fontSize: 24,
      lineHeight: 1.2,
      zoom: 50,
      lineNumbers: true,
      openLastFile: true,
    });
  });

  it("applies data-theme, data-variant, and document CSS variables to the root element", () => {
    const root = document.createElement("html");
    applySettingsToDocument(
      {
        ...DEFAULT_SETTINGS,
        theme: "acid-green",
        font: "serif",
        fontSize: 16,
        lineHeight: 1.8,
        docWidth: "wide",
        zoom: 125,
      },
      root,
      { theme: "acid-green", variant: "light" },
    );

    expect(root.getAttribute("data-theme")).toBe("acid-green");
    expect(root.getAttribute("data-variant")).toBe("light");
    expect(root.style.getPropertyValue("--md-font-family")).toBe(
      "var(--app-font-serif)",
    );
    expect(root.style.getPropertyValue("--md-font-size")).toBe("20.00px");
    expect(root.style.getPropertyValue("--md-line-height")).toBe("1.8");
    expect(root.style.getPropertyValue("--md-max-width")).toBe("1040px");
  });

  it("persists selected theme, variant, and favorites in localStorage", () => {
    saveThemeToStorage("aurora", "light");
    expect(loadThemeFromStorage()).toEqual({ theme: "aurora", variant: "light" });

    saveFavoriteThemes(["aurora", "synthwave", "aurora", "unknown-id"]);
    expect(loadFavoriteThemes()).toEqual(["aurora", "synthwave"]);
  });
});
