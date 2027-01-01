/**
 * Extracts document headings and reading statistics from sanitized HTML.
 * No React code lives in `frontend/src/markdown/`.
 *
 * @typedef {Object} HeadingItem
 * @property {string} id
 * @property {number} level
 * @property {string} text
 *
 * @typedef {Object} DocumentMetrics
 * @property {HeadingItem[]} headings
 * @property {number} wordCount
 * @property {number} readingMinutes
 *
 * @param {string} html
 * @returns {DocumentMetrics}
 */
export function extractDocumentMetrics(html) {
  if (typeof document === "undefined" || !html) {
    return { headings: [], wordCount: 0, readingMinutes: 0 };
  }

  const template = document.createElement("template");
  template.innerHTML = html;

  const headingNodes = template.content.querySelectorAll("h1, h2, h3, h4, h5, h6");
  const headings = [];
  for (const node of headingNodes) {
    const id = node.getAttribute("id") ?? "";
    const text = (node.textContent ?? "").trim();
    const level = Number(node.tagName.slice(1));
    if (id && text && Number.isFinite(level)) {
      headings.push({ id, level, text });
    }
  }

  const rawText = (template.content.textContent ?? "").trim();
  const wordCount = rawText ? rawText.split(/\s+/).filter(Boolean).length : 0;
  const readingMinutes = wordCount === 0 ? 0 : Math.max(1, Math.ceil(wordCount / 200));

  return { headings, wordCount, readingMinutes };
}
