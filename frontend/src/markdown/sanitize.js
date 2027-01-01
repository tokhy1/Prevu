import createDOMPurify from "dompurify";
import {
  classifyLink,
  isRemoteUrl,
  isSafeDataImage,
  LOCAL_IMAGE_ROUTE,
  resolveLocalImagePath,
  toLocalImageUrl,
} from "./paths.js";

const ALLOWED_TAGS = [
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "p",
  "div",
  "span",
  "br",
  "hr",
  "blockquote",
  "pre",
  "code",
  "ul",
  "ol",
  "li",
  "dl",
  "dt",
  "dd",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "th",
  "td",
  "strong",
  "em",
  "b",
  "i",
  "u",
  "s",
  "del",
  "ins",
  "mark",
  "kbd",
  "sup",
  "sub",
  "a",
  "img",
  "figure",
  "figcaption",
  "details",
  "summary",
  "section",
  "input",
];

const ALLOWED_ATTR = [
  "id",
  "class",
  "dir",
  "lang",
  "title",
  "href",
  "rel",
  "src",
  "alt",
  "width",
  "height",
  "colspan",
  "rowspan",
  "open",
  "start",
  "type",
  "checked",
  "disabled",
  "data-link-kind",
  "data-blocked-link",
  "data-blocked-image",
  "data-callout",
  "data-math-display",
  "data-mermaid",
  "data-wikilink",
  "style",
];

const FORBID_TAGS = [
  "script",
  "style",
  "iframe",
  "frame",
  "frameset",
  "object",
  "embed",
  "applet",
  "form",
  "button",
  "select",
  "textarea",
  "option",
  "base",
  "meta",
  "link",
  "svg",
  "math",
  "audio",
  "video",
  "source",
  "track",
  "canvas",
  "noscript",
  "template",
  "slot",
];

const TEXT_ALIGN_RE = /^text-align\s*:\s*(left|center|right|justify)\s*;?$/i;

function getPurifier() {
  if (typeof window === "undefined") {
    throw new Error("DOMPurify requires a DOM window");
  }
  return createDOMPurify(window);
}

/**
 * Sanitizes HTML produced from Markdown (including raw HTML blocks such as
 * <details>) before it enters the DOM. Enforces safe tags, strips active
 * content, blocks remote images, and keeps table column alignment safe.
 *
 * @param {string} rawHtml
 * @param {{ docFolder?: string }} [options]
 * @returns {{ html: string, blockedRemoteImages: number }}
 */
export function sanitizeMarkdownHtml(rawHtml, options = {}) {
  const purify = getPurifier();
  const docFolder = options.docFolder ?? "";
  let blockedRemoteImages = 0;

  purify.addHook("uponSanitizeAttribute", (node, data) => {
    if (data.attrName === "style") {
      const tag = node.tagName;
      if ((tag === "TH" || tag === "TD") && TEXT_ALIGN_RE.test(data.attrValue)) {
        const align = data.attrValue.match(TEXT_ALIGN_RE)[1].toLowerCase();
        data.attrValue = `text-align: ${align}`;
      } else {
        data.keepAttr = false;
      }
    }
  });

  purify.addHook("afterSanitizeAttributes", (node) => {
    const tag = node.tagName;

    if (tag === "INPUT") {
      const isTaskCheckbox =
        node.getAttribute("type") === "checkbox" &&
        node.classList.contains("task-list-item-checkbox") &&
        Boolean(node.closest("li.task-list-item"));
      if (!isTaskCheckbox) {
        node.remove();
        return;
      }
      node.setAttribute("disabled", "");
      return;
    }

    if (tag === "A") {
      const href = node.getAttribute("href") ?? "";
      const classified = classifyLink(href);
      if (classified.kind === "blocked") {
        node.removeAttribute("href");
        node.setAttribute("data-blocked-link", "true");
        return;
      }
      if (classified.kind === "external") {
        node.setAttribute("rel", "noopener noreferrer");
        node.setAttribute("data-link-kind", "external");
      } else if (classified.kind === "local") {
        node.setAttribute("data-link-kind", "local");
      } else {
        node.setAttribute("data-link-kind", "anchor");
      }
      return;
    }

    if (tag === "IMG") {
      const rawSrc = node.getAttribute("src") ?? "";
      if (rawSrc.startsWith(LOCAL_IMAGE_ROUTE) || isSafeDataImage(rawSrc)) {
        return;
      }

      if (isRemoteUrl(rawSrc)) {
        blockedRemoteImages += 1;
        const alt = node.getAttribute("alt") ?? "";
        const span = node.ownerDocument.createElement("span");
        span.className = "prevu-blocked-image";
        span.setAttribute("data-blocked-image", "remote");
        span.textContent = alt
          ? `Remote image blocked: ${alt}`
          : "Remote image blocked";
        node.replaceWith(span);
        return;
      }

      const localPath = resolveLocalImagePath(docFolder, rawSrc);
      if (localPath) {
        node.setAttribute("src", toLocalImageUrl(localPath));
        return;
      }

      const alt = node.getAttribute("alt") ?? "";
      const span = node.ownerDocument.createElement("span");
      span.className = "prevu-blocked-image";
      span.setAttribute("data-blocked-image", "unsafe");
      span.textContent = alt ? `Image blocked: ${alt}` : "Image blocked";
      node.replaceWith(span);
    }
  });

  try {
    const html = purify.sanitize(typeof rawHtml === "string" ? rawHtml : "", {
      ALLOWED_TAGS,
      ALLOWED_ATTR,
      FORBID_TAGS,
      ALLOW_DATA_ATTR: false,
      ALLOW_UNKNOWN_PROTOCOLS: false,
      RETURN_TRUSTED_TYPE: false,
    });
    return { html, blockedRemoteImages };
  } finally {
    purify.removeAllHooks();
  }
}
