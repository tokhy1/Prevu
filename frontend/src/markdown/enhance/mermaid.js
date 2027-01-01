/**
 * Lazy-loaded Mermaid diagram renderer. `mermaid` is imported only when a
 * document contains ```mermaid fenced blocks. Always runs in `strict` security
 * mode and renders an isolated error box on invalid diagram syntax so the rest
 * of the document keeps rendering. No React code lives here.
 */

const rawDiagramByElement = new WeakMap();
let mermaidPromise = null;
let renderCounter = 0;

async function getMermaid() {
  if (!mermaidPromise) {
    mermaidPromise = import("mermaid")
      .then((mod) => mod.default ?? mod)
      .catch((error) => {
        mermaidPromise = null;
        throw error;
      });
  }
  return mermaidPromise;
}

function ensureWrapper(el) {
  if (el.tagName === "PRE") {
    const code = el.querySelector("code");
    const source = (code ? code.textContent : el.textContent) ?? "";
    const trimmed = source.replace(/\r?\n$/, "");
    const wrapper = el.ownerDocument.createElement("div");
    wrapper.className = "prevu-mermaid";
    wrapper.setAttribute("data-mermaid", "true");
    wrapper.setAttribute("dir", "ltr");

    const pre = el.ownerDocument.createElement("pre");
    pre.textContent = trimmed;
    wrapper.appendChild(pre);

    rawDiagramByElement.set(wrapper, trimmed);
    el.replaceWith(wrapper);
    return { wrapper, source: trimmed };
  }

  const cached = rawDiagramByElement.get(el);
  if (typeof cached === "string") {
    return { wrapper: el, source: cached };
  }
  const source = (el.textContent ?? "").replace(/\r?\n$/, "");
  rawDiagramByElement.set(el, source);
  return { wrapper: el, source };
}

function renderMermaidError(wrapper, source, message) {
  const doc = wrapper.ownerDocument;
  wrapper.classList.add("prevu-enhance-error");
  wrapper.setAttribute("data-mermaid-error", "true");
  wrapper.textContent = "";

  const title = doc.createElement("p");
  title.className = "prevu-enhance-error-title";
  title.textContent = `Diagram error: ${message}`;
  wrapper.appendChild(title);

  const pre = doc.createElement("pre");
  pre.className = "prevu-enhance-error-source";
  pre.setAttribute("dir", "ltr");
  const code = doc.createElement("code");
  code.textContent = source;
  pre.appendChild(code);
  wrapper.appendChild(pre);
}

/**
 * Enhances `pre[data-mermaid="true"]` (and already-upgraded `.prevu-mermaid`)
 * blocks inside `container` using lazy-loaded Mermaid in `strict` mode.
 *
 * @param {HTMLElement | null} container
 * @param {{ dark?: boolean, isCancelled?: () => boolean }} [options]
 * @returns {Promise<boolean>} true when at least one diagram rendered or failed cleanly
 */
export async function enhanceMermaidBlocks(container, options = {}) {
  if (!container) {
    return false;
  }
  const blocks = Array.from(container.querySelectorAll('[data-mermaid="true"]'));
  if (blocks.length === 0) {
    return false;
  }

  const isCancelled =
    typeof options.isCancelled === "function" ? options.isCancelled : () => false;

  const prepared = blocks.map(ensureWrapper);

  try {
    const mermaid = await getMermaid();
    if (isCancelled()) {
      return false;
    }

    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      theme: options.dark ? "dark" : "default",
    });

    let updatedAny = false;
    for (const item of prepared) {
      if (isCancelled()) {
        return updatedAny;
      }
      const diagramId = `prevu-mermaid-${++renderCounter}`;
      try {
        await mermaid.parse(item.source);
        const result = await mermaid.render(diagramId, item.source);
        if (isCancelled()) {
          return updatedAny;
        }
        item.wrapper.classList.remove("prevu-enhance-error");
        item.wrapper.removeAttribute("data-mermaid-error");
        item.wrapper.innerHTML = result?.svg ?? "";
        updatedAny = true;
      } catch (error) {
        // Clean up any detached error container Mermaid may have appended to body.
        const stray = item.wrapper.ownerDocument.getElementById(`d${diagramId}`);
        if (stray) {
          stray.remove();
        }
        const msg =
          error instanceof Error && error.message
            ? error.message
            : "Could not render diagram.";
        renderMermaidError(item.wrapper, item.source, msg);
        updatedAny = true;
      }
    }
    return updatedAny;
  } catch (error) {
    if (!isCancelled()) {
      const msg =
        error instanceof Error && error.message
          ? error.message
          : "Could not load Mermaid renderer.";
      for (const item of prepared) {
        renderMermaidError(item.wrapper, item.source, msg);
      }
    }
    return false;
  }
}
