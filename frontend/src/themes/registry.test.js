import { describe, expect, it } from "vitest";
import {
  CODE_THEMES,
  DEFAULT_THEME_ID,
  DOC_WIDTHS,
  FONTS,
  getDocWidthCss,
  getFontCss,
  getTheme,
  getThemeSwatch,
  resolveShikiTheme,
  resolveThemeVariant,
  THEME_CATEGORIES,
  THEMES,
} from "./registry.js";

describe("theme registry", () => {
  it("lists exactly 12 themes organized into 4 categories", () => {
    expect(THEME_CATEGORIES.map((c) => c.id)).toEqual([
      "gen-z-creative",
      "modern-minimal",
      "futuristic-ai",
      "colorful-aesthetic",
    ]);
    expect(THEMES).toHaveLength(12);
    expect(THEMES.map((theme) => theme.id)).toEqual([
      "acid-green",
      "cyberpunk",
      "y2k-chrome",
      "linear-dark",
      "vercel-mono",
      "soft-luxury",
      "ai-future",
      "aurora",
      "glassmorphism",
      "pastel-dream",
      "synthwave",
      "forest",
    ]);
    for (const cat of THEME_CATEGORIES) {
      expect(THEMES.filter((t) => t.category === cat.id)).toHaveLength(3);
    }
    expect(CODE_THEMES.length).toBeGreaterThanOrEqual(7);
    expect(FONTS.map((f) => f.id)).toEqual(["sans", "serif", "mono"]);
    expect(DOC_WIDTHS.map((w) => w.id)).toEqual([
      "narrow",
      "medium",
      "wide",
      "full",
    ]);
  });

  it("falls back to default theme for unknown IDs and normalizes variants", () => {
    expect(getTheme("unknown").id).toBe(DEFAULT_THEME_ID);
    expect(DEFAULT_THEME_ID).toBe("linear-dark");
    expect(getFontCss("unknown")).toBe("var(--app-font-ui)");
    expect(getDocWidthCss("unknown")).toBe("820px");
    expect(resolveThemeVariant("cyberpunk", "light")).toBe("dark");
    expect(resolveThemeVariant("acid-green", "light")).toBe("light");
    expect(getThemeSwatch("acid-green", "light").accent).toMatch(/^#/);
  });

  it("resolves Shiki themes based on app theme, variant, and codeTheme override", () => {
    expect(resolveShikiTheme("linear-dark", "auto", true, "dark")).toBe(
      "tokyo-night",
    );
    expect(resolveShikiTheme("linear-dark", "auto", false, "light")).toBe(
      "github-light",
    );
    expect(resolveShikiTheme("cyberpunk", "auto", true, "dark")).toBe("dracula");
    expect(resolveShikiTheme("forest", "auto", false, "light")).toBe(
      "solarized-light",
    );
    expect(resolveShikiTheme("acid-green", "dracula", false)).toBe("dracula");
  });
});
