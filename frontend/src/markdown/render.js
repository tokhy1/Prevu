import { extractFrontmatter } from "./frontmatter.js";
import { extractDocumentMetrics } from "./metrics.js";
import { parseMarkdown } from "./parser.js";
import { sanitizeMarkdownHtml } from "./sanitize.js";

/**
 * Renders raw Markdown text into sanitized HTML, frontmatter metadata, and
 * heading/word metrics. No React code lives in `frontend/src/markdown/`.
 *
 * @param {string} content
 * @param {{ docFolder?: string }} [options]
 * @returns {{
 *   html: string,
 *   frontmatter: import("./frontmatter.js").FrontmatterData | null,
 *   blockedRemoteImages: number,
 *   headings: import("./metrics.js").HeadingItem[],
 *   wordCount: number,
 *   readingMinutes: number,
 * }}
 */
export function renderMarkdown(content, options = {}) {
  const { frontmatter, body } = extractFrontmatter(content);
  const { rawHtml, blockedRemoteImages: parserBlocked } = parseMarkdown(
    body,
    options,
  );
  const { html, blockedRemoteImages: sanitizerBlocked } = sanitizeMarkdownHtml(
    rawHtml,
    options,
  );
  const { headings, wordCount, readingMinutes } = extractDocumentMetrics(html);

  return {
    html,
    frontmatter,
    blockedRemoteImages: parserBlocked + sanitizerBlocked,
    headings,
    wordCount,
    readingMinutes,
  };
}
