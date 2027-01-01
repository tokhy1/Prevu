/**
 * Lazy-loaded Shiki code highlighter. `@shikijs/*` modules are imported only
 * when the rendered document actually contains a fenced/indented code block.
 * No React code lives in `frontend/src/markdown/`.
 */

const THEME_LOADERS = {
  "github-light": () => import("@shikijs/themes/github-light"),
  "github-dark": () => import("@shikijs/themes/github-dark"),
  nord: () => import("@shikijs/themes/nord"),
  dracula: () => import("@shikijs/themes/dracula"),
  "tokyo-night": () => import("@shikijs/themes/tokyo-night"),
  "solarized-light": () => import("@shikijs/themes/solarized-light"),
};

const LANG_LOADERS = {
  bash: () => import("@shikijs/langs/bash"),
  c: () => import("@shikijs/langs/c"),
  cpp: () => import("@shikijs/langs/cpp"),
  css: () => import("@shikijs/langs/css"),
  diff: () => import("@shikijs/langs/diff"),
  go: () => import("@shikijs/langs/go"),
  html: () => import("@shikijs/langs/html"),
  javascript: () => import("@shikijs/langs/javascript"),
  json: () => import("@shikijs/langs/json"),
  jsx: () => import("@shikijs/langs/jsx"),
  markdown: () => import("@shikijs/langs/markdown"),
  powershell: () => import("@shikijs/langs/powershell"),
  python: () => import("@shikijs/langs/python"),
  rust: () => import("@shikijs/langs/rust"),
  sql: () => import("@shikijs/langs/sql"),
  toml: () => import("@shikijs/langs/toml"),
  tsx: () => import("@shikijs/langs/tsx"),
  typescript: () => import("@shikijs/langs/typescript"),
  xml: () => import("@shikijs/langs/xml"),
  yaml: () => import("@shikijs/langs/yaml"),
};

const LANG_ALIASES = {
  js: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  ts: "typescript",
  mts: "typescript",
  cts: "typescript",
  py: "python",
  rs: "rust",
  sh: "bash",
  shell: "bash",
  zsh: "bash",
  shellscript: "bash",
  ps1: "powershell",
  pwsh: "powershell",
  yml: "yaml",
  md: "markdown",
  "c++": "cpp",
  cc: "cpp",
  cxx: "cpp",
  htm: "html",
};

const rawCodeByElement = new WeakMap();
let highlighterPromise = null;
const loadedThemes = new Set();
const loadedLangs = new Set();

function resolveLanguage(codeEl) {
  for (const cls of codeEl.classList) {
    if (!cls.startsWith("language-")) {
      continue;
    }
    const raw = cls.slice("language-".length).trim().toLowerCase();
    const mapped = LANG_ALIASES[raw] ?? raw;
    if (LANG_LOADERS[mapped]) {
      return mapped;
    }
  }
  return "";
}

function getRawCode(codeEl) {
  if (rawCodeByElement.has(codeEl)) {
    return rawCodeByElement.get(codeEl);
  }
  const text = (codeEl.textContent ?? "").replace(/\r?\n$/, "");
  rawCodeByElement.set(codeEl, text);
  return text;
}

function renderPlainLines(codeEl, rawCode) {
  const doc = codeEl.ownerDocument;
  const fragment = doc.createDocumentFragment();
  const lines = rawCode.split(/\r?\n/);

  for (const line of lines) {
    const lineSpan = doc.createElement("span");
    lineSpan.className = "prevu-code-line";
    lineSpan.textContent = line;
    fragment.appendChild(lineSpan);
  }
  codeEl.replaceChildren(fragment);
}

function renderTokenLines(codeEl, lines) {
  const doc = codeEl.ownerDocument;
  const fragment = doc.createDocumentFragment();

  for (const line of lines) {
    const lineSpan = doc.createElement("span");
    lineSpan.className = "prevu-code-line";
    for (const token of line) {
      const span = doc.createElement("span");
      span.textContent = token.content;
      if (token.color) {
        span.style.color = token.color;
      }
      if (token.fontStyle) {
        if (token.fontStyle & 1) {
          span.style.fontStyle = "italic";
        }
        if (token.fontStyle & 2) {
          span.style.fontWeight = "600";
        }
        if (token.fontStyle & 4) {
          span.style.textDecoration = "underline";
        }
      }
      lineSpan.appendChild(span);
    }
    fragment.appendChild(lineSpan);
  }
  codeEl.replaceChildren(fragment);
}

async function getHighlighter() {
  if (!highlighterPromise) {
    highlighterPromise = (async () => {
      const [{ createHighlighterCore }, { createJavaScriptRegexEngine }] =
        await Promise.all([
          import("@shikijs/core"),
          import("@shikijs/engine-javascript"),
        ]);
      return createHighlighterCore({
        themes: [],
        langs: [],
        engine: createJavaScriptRegexEngine({ forgiving: true }),
      });
    })().catch((error) => {
      highlighterPromise = null;
      throw error;
    });
  }
  return highlighterPromise;
}

async function ensureTheme(highlighter, themeId) {
  const effectiveTheme = THEME_LOADERS[themeId] ? themeId : "github-light";
  if (!loadedThemes.has(effectiveTheme)) {
    const mod = await THEME_LOADERS[effectiveTheme]();
    await highlighter.loadTheme(mod.default ?? mod);
    loadedThemes.add(effectiveTheme);
  }
  return effectiveTheme;
}

async function ensureLang(highlighter, langId) {
  if (!langId || !LANG_LOADERS[langId]) {
    return "";
  }
  if (!loadedLangs.has(langId)) {
    const mod = await LANG_LOADERS[langId]();
    await highlighter.loadLanguage(mod.default ?? mod);
    loadedLangs.add(langId);
  }
  return langId;
}

/**
 * Enhances `<pre><code>` blocks inside `container` using lazy-loaded Shiki.
 * When a document has no code blocks, no Shiki module is loaded.
 *
 * @param {HTMLElement | null} container
 * @param {{ shikiTheme?: string, isCancelled?: () => boolean }} [options]
 * @returns {Promise<boolean>} true when Shiki highlighted at least one block
 */
export async function enhanceCodeBlocks(container, options = {}) {
  if (!container) {
    return false;
  }
  const blocks = Array.from(
    container.querySelectorAll('pre:not([data-mermaid="true"]) > code'),
  );
  if (blocks.length === 0) {
    return false;
  }

  const isCancelled =
    typeof options.isCancelled === "function" ? options.isCancelled : () => false;

  // Prepare line wrappers immediately so line numbers work even before Shiki
  // finishes loading or when a block uses an unsupported language.
  const prepared = blocks.map((codeEl) => {
    const rawCode = getRawCode(codeEl);
    const lang = resolveLanguage(codeEl);
    renderPlainLines(codeEl, rawCode);
    return { codeEl, rawCode, lang };
  });

  const highlightedBlocks = prepared.filter((item) => item.lang !== "");
  if (highlightedBlocks.length === 0) {
    return false;
  }

  try {
    const highlighter = await getHighlighter();
    if (isCancelled()) {
      return false;
    }

    const theme = await ensureTheme(
      highlighter,
      options.shikiTheme ?? "github-light",
    );
    if (isCancelled()) {
      return false;
    }

    const uniqueLangs = [...new Set(highlightedBlocks.map((item) => item.lang))];
    await Promise.all(uniqueLangs.map((lang) => ensureLang(highlighter, lang)));
    if (isCancelled()) {
      return false;
    }

    for (const item of highlightedBlocks) {
      const tokens = highlighter.codeToTokensBase(item.rawCode, {
        lang: item.lang,
        theme,
      });
      renderTokenLines(item.codeEl, tokens);
    }
    return true;
  } catch {
    // Plain lines remain rendered cleanly if highlighting fails.
    return false;
  }
}
