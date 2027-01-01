import { describe, expect, it } from "vitest";
import { enhanceCodeBlocks } from "./code.js";

describe("enhanceCodeBlocks", () => {
  it("does nothing when the document has no code blocks", async () => {
    const container = document.createElement("div");
    container.innerHTML = "<p>Just text.</p>";

    const highlighted = await enhanceCodeBlocks(container, {
      shikiTheme: "github-light",
    });
    expect(highlighted).toBe(false);
  });

  it("wraps unknown-language blocks into code lines without failing", async () => {
    const container = document.createElement("div");
    container.innerHTML =
      '<pre dir="ltr"><code class="language-unknownlang">line 1\nline 2\n</code></pre>';

    const highlighted = await enhanceCodeBlocks(container, {
      shikiTheme: "github-light",
    });
    expect(highlighted).toBe(false);
    const lines = container.querySelectorAll(".prevu-code-line");
    expect(lines).toHaveLength(2);
    expect(lines[0].textContent).toBe("line 1");
    expect(lines[1].textContent).toBe("line 2");
  });

  it("highlights supported languages with Shiki and updates colors on theme switch", async () => {
    const container = document.createElement("div");
    container.innerHTML =
      '<pre dir="ltr"><code class="language-js">const x = 42;\n</code></pre>';

    const first = await enhanceCodeBlocks(container, {
      shikiTheme: "github-light",
    });
    expect(first).toBe(true);
    const lightColors = Array.from(
      container.querySelectorAll(".prevu-code-line span"),
    ).map((el) => el.style.color);
    expect(lightColors.some(Boolean)).toBe(true);

    const second = await enhanceCodeBlocks(container, {
      shikiTheme: "dracula",
    });
    expect(second).toBe(true);
    const darkColors = Array.from(
      container.querySelectorAll(".prevu-code-line span"),
    ).map((el) => el.style.color);
    expect(darkColors.some(Boolean)).toBe(true);
    expect(darkColors).not.toEqual(lightColors);
    expect(container.querySelector(".prevu-code-line")?.textContent).toBe(
      "const x = 42;",
    );
  }, 15000);
});
