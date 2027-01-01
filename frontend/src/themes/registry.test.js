import { describe, expect, it } from "vitest";
import {
  CODE_THEMES,
  DOC_WIDTHS,
  FONTS,
  getDocWidthCss,
  getFontCss,
  getTheme,
  resolveShikiTheme,
  THEMES,
} from "./registry.js";

describe("theme registry", () => {
  it("lists all 8 planned themes and expected registries", () => {
    expect(THEMES.map((theme) => theme.id)).toEqual([
      "system",
      "github-light",
      "github-dark",
      "nord",
      "dracula",
      "tokyo-night",
      "solarized-light",
      "sepia",
    ]);
    expect(CODE_THEMES.length).toBeGreaterThanOrEqual(7);
    expect(FONTS.map((f) => f.id)).toEqual(["sans", "serif", "mono"]);
    expect(DOC_WIDTHS.map((w) => w.id)).toEqual([
      "narrow",
      "medium",
      "wide",
      "full",
    ]);
  });

  it("falls back to system theme for unknown IDs", () => {
    expect(getTheme("unknown").id).toBe("system");
    expect(getFontCss("unknown")).toBe("var(--app-font-ui)");
    expect(getDocWidthCss("unknown")).toBe("820px");
  });

  it("resolves Shiki themes based on app theme, codeTheme override, and OS mode", () => {
    expect(resolveShikiTheme("system", "auto", false)).toBe("github-light");
    expect(resolveShikiTheme("system", "auto", true)).toBe("github-dark");
    expect(resolveShikiTheme("nord", "auto", false)).toBe("nord");
    expect(resolveShikiTheme("sepia", "auto", false)).toBe("solarized-light");
    expect(resolveShikiTheme("github-light", "dracula", false)).toBe("dracula");
  });
});
