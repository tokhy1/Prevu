/**
 * Extracts optional YAML-style frontmatter from the start of a Markdown
 * document without running any code or bringing in a full YAML parser.
 *
 * @typedef {Object} FrontmatterEntry
 * @property {string} key
 * @property {string} value
 *
 * @typedef {Object} FrontmatterData
 * @property {FrontmatterEntry[]} entries
 * @property {string} raw
 *
 * @param {string} source
 * @returns {{ frontmatter: FrontmatterData | null, body: string }}
 */
export function extractFrontmatter(source) {
  const text = typeof source === "string" ? source : "";
  const match = text.match(/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
  if (!match) {
    const emptyMatch = text.match(/^---[ \t]*\r?\n---[ \t]*(?:\r?\n|$)/);
    if (!emptyMatch) {
      return { frontmatter: null, body: text };
    }
    return {
      frontmatter: { entries: [], raw: "" },
      body: text.slice(emptyMatch[0].length),
    };
  }

  const raw = match[1];
  // A leading "---" followed immediately by a blank line is a thematic break,
  // not a frontmatter block.
  if (/^\s*$/.test(raw.split(/\r?\n/)[0] ?? "")) {
    return { frontmatter: null, body: text };
  }

  const body = text.slice(match[0].length);
  return {
    frontmatter: {
      entries: parseFrontmatterEntries(raw),
      raw,
    },
    body,
  };
}

function unquote(value) {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseFrontmatterEntries(raw) {
  const entries = [];
  const lines = raw.split(/\r?\n/);

  for (const line of lines) {
    if (!line.trim() || /^\s*#/.test(line)) {
      continue;
    }

    const listMatch = line.match(/^\s+-\s+(.+)$/);
    if (listMatch && entries.length > 0) {
      const prev = entries[entries.length - 1];
      const item = unquote(listMatch[1]);
      prev.value = prev.value ? `${prev.value}, ${item}` : item;
      continue;
    }

    const kvMatch = line.match(/^([A-Za-z0-9_.-]+)\s*:\s*(.*)$/);
    if (!kvMatch) {
      continue;
    }
    entries.push({
      key: kvMatch[1],
      value: unquote(kvMatch[2]),
    });
  }

  return entries;
}
