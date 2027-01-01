import { describe, expect, it } from "vitest";
import { enhanceMathBlocks } from "./math.js";

describe("enhanceMathBlocks", () => {
  it("does nothing when the document has no math expressions", async () => {
    const container = document.createElement("div");
    container.innerHTML = "<p>Plain text only.</p>";

    const rendered = await enhanceMathBlocks(container);
    expect(rendered).toBe(false);
  });

  it("renders inline and display KaTeX math with trust disabled", async () => {
    const container = document.createElement("div");
    container.innerHTML = [
      '<span class="prevu-math-inline" data-math-display="false" dir="ltr">E = mc^2</span>',
      '<div class="prevu-math-block" data-math-display="true" dir="ltr">\\frac{1}{2}</div>',
      '<span class="prevu-math-inline" data-math-display="false" dir="ltr">\\href{javascript:alert(1)}{click}</span>',
    ].join("");

    const rendered = await enhanceMathBlocks(container);
    expect(rendered).toBe(true);
    expect(container.querySelectorAll(".katex")).toHaveLength(3);
    expect(container.querySelectorAll(".katex-display")).toHaveLength(1);
    expect(container.querySelector('a[href^="javascript"]')).toBeNull();
  }, 15000);

  it("renders an isolated error box for invalid TeX without breaking valid expressions", async () => {
    const container = document.createElement("div");
    container.innerHTML = [
      '<span class="prevu-math-inline" data-math-display="false" dir="ltr">\\invalidcommand{</span>',
      '<span class="prevu-math-inline" data-math-display="false" dir="ltr">x + y</span>',
    ].join("");

    const rendered = await enhanceMathBlocks(container);
    expect(rendered).toBe(true);

    const errored = container.querySelector('[data-math-error="true"]');
    expect(errored).not.toBeNull();
    expect(errored).toHaveClass("prevu-enhance-error");
    expect(errored).toHaveTextContent(/Math error:/);
    expect(errored).toHaveTextContent("\\invalidcommand{");

    // Sibling expression still renders properly.
    expect(container.querySelectorAll(".katex")).toHaveLength(1);
  }, 15000);
});
