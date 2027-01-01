import { beforeEach, describe, expect, it, vi } from "vitest";

const { initializeMock, parseMock, renderMock } = vi.hoisted(() => ({
  initializeMock: vi.fn(),
  parseMock: vi.fn(),
  renderMock: vi.fn(),
}));

vi.mock("mermaid", () => ({
  default: {
    initialize: initializeMock,
    parse: parseMock,
    render: renderMock,
  },
}));

import { enhanceMermaidBlocks } from "./mermaid.js";

beforeEach(() => {
  initializeMock.mockReset();
  parseMock.mockReset();
  renderMock.mockReset();
});

describe("enhanceMermaidBlocks", () => {
  it("does nothing when the document has no mermaid blocks", async () => {
    const container = document.createElement("div");
    container.innerHTML = "<pre><code>const x = 1;</code></pre>";

    const rendered = await enhanceMermaidBlocks(container);
    expect(rendered).toBe(false);
    expect(initializeMock).not.toHaveBeenCalled();
  });

  it("renders diagrams in strict mode and re-renders on theme changes", async () => {
    const container = document.createElement("div");
    container.innerHTML =
      '<pre data-mermaid="true" dir="ltr"><code class="language-mermaid">flowchart LR\n  A --> B\n</code></pre>';

    parseMock.mockResolvedValue({ diagramType: "flowchart" });
    renderMock.mockResolvedValue({ svg: '<svg data-testid="diagram"></svg>' });

    const first = await enhanceMermaidBlocks(container, { dark: false });
    expect(first).toBe(true);
    expect(initializeMock).toHaveBeenCalledWith({
      startOnLoad: false,
      securityLevel: "strict",
      theme: "default",
    });
    expect(container.querySelector(".prevu-mermaid svg")).not.toBeNull();

    // Re-running with dark theme uses the cached source without losing it.
    const second = await enhanceMermaidBlocks(container, { dark: true });
    expect(second).toBe(true);
    expect(initializeMock).toHaveBeenLastCalledWith({
      startOnLoad: false,
      securityLevel: "strict",
      theme: "dark",
    });
    expect(renderMock).toHaveBeenLastCalledWith(
      expect.stringMatching(/^prevu-mermaid-/),
      "flowchart LR\n  A --> B",
    );
  });

  it("shows an error box for invalid mermaid syntax without breaking valid diagrams", async () => {
    const container = document.createElement("div");
    container.innerHTML = [
      '<pre data-mermaid="true" dir="ltr"><code class="language-mermaid">not valid mermaid</code></pre>',
      '<pre data-mermaid="true" dir="ltr"><code class="language-mermaid">flowchart TD\n  A --> B</code></pre>',
    ].join("");

    parseMock
      .mockRejectedValueOnce(new Error("Syntax error in text"))
      .mockResolvedValueOnce({ diagramType: "flowchart" });
    renderMock.mockResolvedValueOnce({ svg: '<svg data-ok="true"></svg>' });

    const updated = await enhanceMermaidBlocks(container, { dark: false });
    expect(updated).toBe(true);

    const errorBox = container.querySelector('[data-mermaid-error="true"]');
    expect(errorBox).not.toBeNull();
    expect(errorBox).toHaveTextContent("Diagram error: Syntax error in text");
    expect(errorBox).toHaveTextContent("not valid mermaid");

    expect(container.querySelector('svg[data-ok="true"]')).not.toBeNull();
  });
});
