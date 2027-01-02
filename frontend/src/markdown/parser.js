import MarkdownIt from "markdown-it";
import footnotePlugin from "markdown-it-footnote";
import taskListsPlugin from "markdown-it-task-lists";
import {
  classifyLink,
  isRemoteUrl,
  isSafeDataImage,
  LOCAL_IMAGE_ROUTE,
  parseWikilink,
  resolveLocalImagePath,
  slugifyHeading,
  toLocalImageUrl,
} from "./paths.js";

const CALLOUT_LABELS = Object.freeze({
  note: "Note",
  tip: "Tip",
  important: "Important",
  warning: "Warning",
  caution: "Caution",
});

const CALLOUT_RE = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:[ \t]+([^\n]*))?/i;

const RTL_TEXT_BLOCKS = new Set([
  "paragraph_open",
  "heading_open",
  "bullet_list_open",
  "ordered_list_open",
  "list_item_open",
  "blockquote_open",
  "table_open",
  "th_open",
  "td_open",
]);

const RTL_CHAR_RE = /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const LTR_CHAR_RE = /[A-Za-z\u00C0-\u024F\u0370-\u052F]/;
const WORD_SPLIT_RE = /[\s\u00A0,.;:!?\u060C\u061B\u061F()[\]{}"'«»“”‘’/\\|—–-]+/;

/**
 * Determines natural text direction for mixed Arabic/English blocks:
 * - No RTL characters -> "auto"
 * - First strong character is RTL -> "rtl" (even if later English product
 *   names like "Markdown" or "Open file" have more total letters)
 * - Starts with LTR but contains RTL -> compare RTL vs LTR word counts so
 *   "Prevu معاين سريع..." and "React هو إطار عمل..." stay RTL while
 *   "Prevu displays Arabic word مرحبا inside English." stays LTR.
 */
function detectDirection(text) {
  if (!text) {
    return "auto";
  }

  let hasRtl = false;
  let firstStrong = "";
  for (const ch of text) {
    if (RTL_CHAR_RE.test(ch)) {
      hasRtl = true;
      if (!firstStrong) {
        firstStrong = "rtl";
      }
    } else if (LTR_CHAR_RE.test(ch) && !firstStrong) {
      firstStrong = "ltr";
    }
  }

  if (!hasRtl) {
    return "auto";
  }
  if (firstStrong === "rtl") {
    return "rtl";
  }

  let rtlWords = 0;
  let ltrWords = 0;
  for (const word of text.split(WORD_SPLIT_RE)) {
    if (!word) {
      continue;
    }
    if (RTL_CHAR_RE.test(word)) {
      rtlWords += 1;
    } else if (LTR_CHAR_RE.test(word)) {
      ltrWords += 1;
    }
  }

  return rtlWords >= ltrWords ? "rtl" : "ltr";
}

function extractNaturalText(token) {
  if (!token) {
    return "";
  }
  if (!Array.isArray(token.children)) {
    return token.content ?? "";
  }
  return token.children
    .filter((child) => child.type === "text")
    .map((child) => child.content)
    .join(" ");
}

function findBlockDirection(tokens, startIndex) {
  const openToken = tokens[startIndex];
  if (openToken.type === "heading_open" || openToken.type === "paragraph_open" || openToken.type === "th_open" || openToken.type === "td_open") {
    const inline = tokens[startIndex + 1];
    if (inline && inline.type === "inline") {
      return detectDirection(extractNaturalText(inline));
    }
    return "auto";
  }

  // For container blocks (lists, items, blockquotes, tables), tally text inside.
  const closeType = openToken.type.replace(/_open$/, "_close");
  let depth = 0;
  const parts = [];
  for (let j = startIndex; j < tokens.length; j++) {
    const tok = tokens[j];
    if (tok.type === openToken.type) {
      depth += 1;
    } else if (tok.type === closeType) {
      depth -= 1;
      if (depth === 0) {
        break;
      }
    } else if (tok.type === "inline") {
      parts.push(extractNaturalText(tok));
    }
  }
  return detectDirection(parts.join(" "));
}

function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function setAttr(token, name, value) {
  const index = token.attrIndex(name);
  if (index < 0) {
    token.attrPush([name, value]);
  } else {
    token.attrs[index][1] = value;
  }
}

function extractInlineText(token) {
  if (!token) {
    return "";
  }
  if (!Array.isArray(token.children)) {
    return token.content ?? "";
  }
  return token.children
    .map((child) => {
      if (child.type === "text" || child.type === "code_inline") {
        return child.content;
      }
      if (child.type === "softbreak" || child.type === "hardbreak") {
        return " ";
      }
      return "";
    })
    .join("");
}

function mathInlineRule(state, silent) {
  if (state.src.charCodeAt(state.pos) !== 0x24 /* $ */) {
    return false;
  }
  if (state.src.charCodeAt(state.pos + 1) === 0x24) {
    return false;
  }
  // Do not treat escaped \$ as math.
  if (state.pos > 0 && state.src.charCodeAt(state.pos - 1) === 0x5c /* \ */) {
    return false;
  }

  const start = state.pos + 1;
  if (start >= state.posMax) {
    return false;
  }
  const firstChar = state.src.charCodeAt(start);
  if (firstChar === 0x20 || firstChar === 0x09 || firstChar === 0x0a) {
    return false;
  }

  let match = start;
  while (match < state.posMax) {
    const ch = state.src.charCodeAt(match);
    if (ch === 0x5c /* \ */) {
      match += 2;
      continue;
    }
    if (ch === 0x0a || ch === 0x60 /* ` */) {
      return false;
    }
    if (ch === 0x24 /* $ */) {
      if (match === start) {
        return false;
      }
      const prevChar = state.src.charCodeAt(match - 1);
      if (prevChar === 0x20 || prevChar === 0x09) {
        return false;
      }
      const nextChar = match + 1 < state.posMax ? state.src.charCodeAt(match + 1) : 0;
      if (nextChar >= 0x30 && nextChar <= 0x39 /* 0-9 */) {
        return false;
      }
      if (!silent) {
        const token = state.push("prevu_math_inline", "", 0);
        token.content = state.src.slice(start, match);
      }
      state.pos = match + 1;
      return true;
    }
    match += 1;
  }

  return false;
}

function mathBlockRule(state, startLine, endLine, silent) {
  let pos = state.bMarks[startLine] + state.tShift[startLine];
  let max = state.eMarks[startLine];

  if (pos + 2 > max || state.src.slice(pos, pos + 2) !== "$$") {
    return false;
  }

  pos += 2;
  let firstLine = state.src.slice(pos, max);

  // Single-line display math: $$ ... $$
  const trimmedFirst = firstLine.trim();
  if (trimmedFirst.endsWith("$$") && trimmedFirst.length >= 2) {
    const inner = trimmedFirst.slice(0, -2).trim();
    if (!inner) {
      return false;
    }
    if (silent) {
      return true;
    }
    state.line = startLine + 1;
    const token = state.push("prevu_math_block", "", 0);
    token.block = true;
    token.content = inner;
    token.map = [startLine, state.line];
    return true;
  }

  if (silent) {
    return true;
  }

  let nextLine = startLine;
  let foundClose = false;
  let lastLine = "";

  while (nextLine + 1 < endLine) {
    nextLine += 1;
    const linePos = state.bMarks[nextLine] + state.tShift[nextLine];
    const lineMax = state.eMarks[nextLine];
    if (linePos < lineMax && state.sCount[nextLine] < state.blkIndent) {
      break;
    }
    const lineText = state.src.slice(linePos, lineMax);
    if (lineText.trim() === "$$") {
      foundClose = true;
      break;
    }
    const closeIdx = lineText.indexOf("$$");
    if (closeIdx >= 0 && lineText.slice(closeIdx + 2).trim() === "") {
      lastLine = lineText.slice(0, closeIdx);
      foundClose = true;
      break;
    }
  }

  if (!foundClose) {
    return false;
  }

  const lines = [];
  if (firstLine.trim()) {
    lines.push(firstLine);
  }
  for (let i = startLine + 1; i < nextLine; i++) {
    const lineStart = state.bMarks[i] + Math.min(state.tShift[i], state.blkIndent);
    lines.push(state.src.slice(lineStart, state.eMarks[i]));
  }
  if (lastLine) {
    lines.push(lastLine);
  }

  state.line = nextLine + 1;
  const token = state.push("prevu_math_block", "", 0);
  token.block = true;
  token.content = lines.join("\n").trim();
  token.map = [startLine, state.line];
  return true;
}

function wikilinkInlineRule(state, silent) {
  if (
    state.pos + 4 > state.posMax ||
    state.src.charCodeAt(state.pos) !== 0x5b ||
    state.src.charCodeAt(state.pos + 1) !== 0x5b
  ) {
    return false;
  }
  if (state.pos > 0 && state.src.charCodeAt(state.pos - 1) === 0x21 /* ! */) {
    return false;
  }

  const start = state.pos + 2;
  const close = state.src.indexOf("]]", start);
  if (close < 0 || close >= state.posMax) {
    return false;
  }
  const rawInner = state.src.slice(start, close);
  if (rawInner.includes("\n")) {
    return false;
  }

  const parsed = parseWikilink(rawInner);
  if (!parsed) {
    return false;
  }

  if (!silent) {
    const open = state.push("link_open", "a", 1);
    open.attrPush(["href", parsed.href]);
    open.attrPush(["data-link-kind", parsed.kind]);
    if (parsed.kind === "local") {
      open.attrPush(["data-wikilink", "true"]);
    }
    const text = state.push("text", "", 0);
    text.content = parsed.label;
    state.push("link_close", "a", -1);
  }

  state.pos = close + 2;
  return true;
}

function applyCalloutTransform(state) {
  const tokens = state.tokens;
  const Token = state.Token;

  for (let i = 0; i < tokens.length; i++) {
    const openToken = tokens[i];
    if (openToken.type !== "blockquote_open") {
      continue;
    }

    const firstP = tokens[i + 1];
    const inline = tokens[i + 2];
    const firstPClose = tokens[i + 3];
    if (
      !firstP ||
      firstP.type !== "paragraph_open" ||
      !inline ||
      inline.type !== "inline" ||
      !firstPClose ||
      firstPClose.type !== "paragraph_close"
    ) {
      continue;
    }

    const match = inline.content.match(CALLOUT_RE);
    if (!match) {
      continue;
    }

    const type = match[1].toLowerCase();
    const customTitle = (match[2] ?? "").trim();
    const titleText = customTitle || CALLOUT_LABELS[type];

    setAttr(openToken, "class", "prevu-callout");
    setAttr(openToken, "data-callout", type);

    const titleOpen = new Token("paragraph_open", "p", 1);
    titleOpen.attrPush(["class", "prevu-callout-title"]);
    titleOpen.attrPush(["dir", "auto"]);
    const titleInline = new Token("inline", "", 0);
    titleInline.content = titleText;
    titleInline.children = [Object.assign(new Token("text", "", 0), { content: titleText })];
    const titleClose = new Token("paragraph_close", "p", -1);

    // Strip the `[!TYPE] title` header line from the first paragraph if a body
    // follows after a newline; otherwise remove the empty marker paragraph.
    const markerLength = match[0].length;
    const restContent = inline.content.slice(markerLength).replace(/^\r?\n/, "");
    if (!restContent.trim()) {
      tokens.splice(i + 1, 3, titleOpen, titleInline, titleClose);
      i += 3;
      continue;
    }

    inline.content = restContent;
    if (Array.isArray(inline.children)) {
      const breakIndex = inline.children.findIndex(
        (child) => child.type === "softbreak" || child.type === "hardbreak",
      );
      if (breakIndex >= 0) {
        inline.children = inline.children.slice(breakIndex + 1);
      } else {
        inline.children = [
          Object.assign(new Token("text", "", 0), { content: restContent }),
        ];
      }
    }

    tokens.splice(i + 1, 0, titleOpen, titleInline, titleClose);
    i += 3;
  }
}

function createMarkdownParser() {
  const md = new MarkdownIt({
    html: true,
    linkify: true,
    typographer: false,
    breaks: false,
  });

  md.linkify.set({ fuzzyEmail: false });
  md.use(footnotePlugin);
  md.use(taskListsPlugin, { enabled: false });

  md.block.ruler.before("fence", "prevu_math_block", mathBlockRule, {
    alt: ["paragraph", "reference", "blockquote", "list"],
  });
  md.inline.ruler.before("escape", "prevu_math_inline", mathInlineRule);
  md.inline.ruler.before("link", "prevu_wikilink", wikilinkInlineRule);

  md.renderer.rules.prevu_math_inline = (tokens, idx) =>
    `<span class="prevu-math-inline" data-math-display="false" dir="ltr">${escapeHtml(tokens[idx].content)}</span>`;

  md.renderer.rules.prevu_math_block = (tokens, idx) =>
    `<div class="prevu-math-block" data-math-display="true" dir="ltr">${escapeHtml(tokens[idx].content)}</div>\n`;

  md.core.ruler.after("block", "prevu_callouts", applyCalloutTransform);

  // Add dir="auto" on text blocks, dir="ltr" on inline code, and stable IDs on
  // headings so Arabic/RTL paragraphs and #anchor links work cleanly.
  md.core.ruler.push("prevu_blocks_and_headings", (state) => {
    const seenHeadings = new Map();
    const tokens = state.tokens;

    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (RTL_TEXT_BLOCKS.has(token.type) && token.attrIndex("dir") < 0) {
        token.attrPush(["dir", findBlockDirection(tokens, i)]);
      }

      if (token.type === "heading_open") {
        const inline = tokens[i + 1];
        const headingText = extractInlineText(inline);
        if (token.attrIndex("id") < 0) {
          token.attrPush(["id", `user-content-${slugifyHeading(headingText, seenHeadings)}`]);
        }
      }

      if (token.type === "inline" && Array.isArray(token.children)) {
        for (const child of token.children) {
          if (child.type === "code_inline" && child.attrIndex("dir") < 0) {
            child.attrPush(["dir", "ltr"]);
          }
        }
      }
    }
  });

  const defaultFence =
    md.renderer.rules.fence ??
    ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));

  md.renderer.rules.fence = (tokens, idx, options, env, self) => {
    const token = tokens[idx];
    const infoLang = (token.info ?? "").trim().split(/\s+/, 1)[0].toLowerCase();
    const rendered = defaultFence(tokens, idx, options, env, self);
    if (infoLang === "mermaid") {
      return rendered.replace(/^<pre(?![^>]*\bdata-mermaid=)/, '<pre data-mermaid="true" dir="ltr"');
    }
    return rendered.replace(/^<pre(?![^>]*\bdir=)/, '<pre dir="ltr"');
  };

  const defaultCodeBlock =
    md.renderer.rules.code_block ??
    ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));

  md.renderer.rules.code_block = (tokens, idx, options, env, self) => {
    const rendered = defaultCodeBlock(tokens, idx, options, env, self);
    return rendered.replace(/^<pre(?![^>]*\bdir=)/, '<pre dir="ltr"');
  };

  const defaultLinkOpen =
    md.renderer.rules.link_open ??
    ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));

  md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
    const token = tokens[idx];
    const href = token.attrGet("href") ?? "";
    const classified = classifyLink(href);
    if (classified.kind === "blocked") {
      token.attrSet("href", "#");
      setAttr(token, "data-blocked-link", "true");
    } else if (classified.kind === "external") {
      setAttr(token, "rel", "noopener noreferrer");
      setAttr(token, "data-link-kind", "external");
    } else if (classified.kind === "local") {
      setAttr(token, "data-link-kind", "local");
    } else {
      setAttr(token, "data-link-kind", "anchor");
    }
    return defaultLinkOpen(tokens, idx, options, env, self);
  };

  md.renderer.rules.image = (tokens, idx, options, env, self) => {
    const token = tokens[idx];
    const rawSrc = token.attrGet("src") ?? "";
    const alt = token.content || self.renderInlineAsText(token.children ?? [], options, env);

    if (isRemoteUrl(rawSrc)) {
      if (env && typeof env === "object") {
        env.blockedRemoteImages = (env.blockedRemoteImages ?? 0) + 1;
      }
      const label = alt ? `Remote image blocked: ${alt}` : "Remote image blocked";
      return `<span class="prevu-blocked-image" data-blocked-image="remote">${escapeHtml(label)}</span>`;
    }

    if (isSafeDataImage(rawSrc)) {
      token.attrSet("src", rawSrc);
      if (alt) {
        token.attrSet("alt", alt);
      }
      return self.renderToken(tokens, idx, options);
    }

    if (rawSrc.startsWith(LOCAL_IMAGE_ROUTE)) {
      return self.renderToken(tokens, idx, options);
    }

    const docFolder = env?.docFolder ?? "";
    const localPath = resolveLocalImagePath(docFolder, rawSrc);
    if (!localPath) {
      const label = alt ? `Image blocked: ${alt}` : "Image blocked";
      return `<span class="prevu-blocked-image" data-blocked-image="unsafe">${escapeHtml(label)}</span>`;
    }

    token.attrSet("src", toLocalImageUrl(localPath));
    token.attrSet("alt", alt);
    return self.renderToken(tokens, idx, options);
  };

  return md;
}

const parser = createMarkdownParser();

/**
 * Renders Markdown body text into unsanitized HTML plus metadata. Callers must
 * pass the returned HTML through sanitizeMarkdownHtml before inserting it into
 * the DOM.
 *
 * @param {string} body
 * @param {{ docFolder?: string }} [options]
 * @returns {{ rawHtml: string, blockedRemoteImages: number }}
 */
export function parseMarkdown(body, options = {}) {
  const env = {
    docFolder: options.docFolder ?? "",
    blockedRemoteImages: 0,
  };
  const rawHtml = parser.render(typeof body === "string" ? body : "", env);
  return {
    rawHtml,
    blockedRemoteImages: env.blockedRemoteImages,
  };
}
