import MarkdownIt from "markdown-it";
import footnotePlugin from "markdown-it-footnote";
import taskListsPlugin from "markdown-it-task-lists";
import {
  classifyLink,
  isRemoteUrl,
  isSafeDataImage,
  LOCAL_IMAGE_ROUTE,
  resolveLocalImagePath,
  slugifyHeading,
  toLocalImageUrl,
} from "./paths.js";

const RTL_TEXT_BLOCKS = new Set([
  "paragraph_open",
  "heading_open",
  "list_item_open",
  "blockquote_open",
  "table_open",
  "th_open",
  "td_open",
]);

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

  // Add dir="auto" on text blocks, dir="ltr" on inline code, and stable IDs on
  // headings so Arabic/RTL paragraphs and #anchor links work cleanly.
  md.core.ruler.push("prevu_blocks_and_headings", (state) => {
    const seenHeadings = new Map();
    const tokens = state.tokens;

    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (RTL_TEXT_BLOCKS.has(token.type) && token.attrIndex("dir") < 0) {
        token.attrPush(["dir", "auto"]);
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
    const rendered = defaultFence(tokens, idx, options, env, self);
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
