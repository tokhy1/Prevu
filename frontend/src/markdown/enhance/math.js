/**
 * Lazy-loaded KaTeX math renderer. `katex` and its bundled offline CSS/fonts
 * are imported only when a document actually contains math expressions.
 * Configured with `trust: false` per PLAN.md. No React code lives here.
 */

const rawMathByElement = new WeakMap();
let katexPromise = null;

async function getKatex() {
  if (!katexPromise) {
    katexPromise = Promise.all([
      import("katex"),
      import("katex/dist/katex.min.css"),
    ])
      .then(([mod]) => mod.default ?? mod)
      .catch((error) => {
        katexPromise = null;
        throw error;
      });
  }
  return katexPromise;
}

function getRawMath(el) {
  if (rawMathByElement.has(el)) {
    return rawMathByElement.get(el);
  }
  const tex = (el.textContent ?? "").trim();
  rawMathByElement.set(el, tex);
  return tex;
}

function renderMathError(el, tex, message) {
  const doc = el.ownerDocument;
  el.classList.add("prevu-enhance-error");
  el.setAttribute("data-math-error", "true");
  el.textContent = "";

  const label = doc.createElement("span");
  label.className = "prevu-enhance-error-title";
  label.textContent = `Math error: ${message}`;
  el.appendChild(label);

  const code = doc.createElement("code");
  code.className = "prevu-enhance-error-source";
  code.setAttribute("dir", "ltr");
  code.textContent = tex;
  el.appendChild(code);
}

/**
 * Enhances `.prevu-math-inline` and `.prevu-math-block` elements inside
 * `container` using lazy-loaded KaTeX. When no math elements exist, KaTeX is
 * never loaded.
 *
 * @param {HTMLElement | null} container
 * @param {{ isCancelled?: () => boolean }} [options]
 * @returns {Promise<boolean>} true when at least one expression rendered
 */
export async function enhanceMathBlocks(container, options = {}) {
  if (!container) {
    return false;
  }
  const elements = Array.from(
    container.querySelectorAll(".prevu-math-inline, .prevu-math-block"),
  );
  if (elements.length === 0) {
    return false;
  }

  const isCancelled =
    typeof options.isCancelled === "function" ? options.isCancelled : () => false;

  const prepared = elements.map((el) => ({
    el,
    tex: getRawMath(el),
    displayMode: el.getAttribute("data-math-display") === "true",
  }));

  try {
    const katex = await getKatex();
    if (isCancelled()) {
      return false;
    }

    let renderedAny = false;
    for (const item of prepared) {
      try {
        const html = katex.renderToString(item.tex, {
          displayMode: item.displayMode,
          trust: false,
          throwOnError: true,
          strict: false,
        });
        item.el.classList.remove("prevu-enhance-error");
        item.el.removeAttribute("data-math-error");
        item.el.innerHTML = html;
        renderedAny = true;
      } catch (error) {
        const msg =
          error instanceof Error && error.message
            ? error.message
            : "Invalid math expression.";
        renderMathError(item.el, item.tex, msg);
        renderedAny = true;
      }
    }
    return renderedAny;
  } catch (error) {
    if (!isCancelled()) {
      const msg =
        error instanceof Error && error.message
          ? error.message
          : "Could not load math renderer.";
      for (const item of prepared) {
        renderMathError(item.el, item.tex, msg);
      }
    }
    return false;
  }
}
