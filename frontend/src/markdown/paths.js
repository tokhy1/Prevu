export const LOCAL_IMAGE_ROUTE = "/_prevu/image";

const SAFE_DATA_IMAGE_RE =
  /^data:image\/(?:png|jpeg|jpg|gif|webp|avif|bmp);base64,[A-Za-z0-9+/=]+$/i;
const WINDOWS_DRIVE_RE = /^[a-zA-Z]:(?:[\\/]|$)/;
const SCHEME_RE = /^([a-zA-Z][a-zA-Z0-9+.-]*):/;

function cleanTarget(raw) {
  let value = typeof raw === "string" ? raw.trim() : "";
  if (value.startsWith("<") && value.endsWith(">")) {
    value = value.slice(1, -1).trim();
  }
  return value;
}

function stripQueryAndHash(value) {
  return value.split(/[?#]/, 1)[0];
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * True when src points to a network URL (blocked by default in Prevu).
 * @param {string} rawSrc
 * @returns {boolean}
 */
export function isRemoteUrl(rawSrc) {
  const src = cleanTarget(rawSrc);
  if (!src) {
    return false;
  }
  if (src.startsWith("//")) {
    return true;
  }
  const match = src.match(SCHEME_RE);
  if (!match) {
    return false;
  }
  const scheme = match[1].toLowerCase();
  // Windows drive letters like C:\foo look like a 1-letter scheme.
  if (scheme.length === 1 && WINDOWS_DRIVE_RE.test(src)) {
    return false;
  }
  return (
    scheme === "http" ||
    scheme === "https" ||
    scheme === "ftp" ||
    scheme === "ws" ||
    scheme === "wss"
  );
}

/**
 * True when src is a safe inline raster data:image URI (excludes SVG).
 * @param {string} rawSrc
 * @returns {boolean}
 */
export function isSafeDataImage(rawSrc) {
  return SAFE_DATA_IMAGE_RE.test(cleanTarget(rawSrc));
}

function joinAndNormalizePath(baseDir, relativePath) {
  const isWindows =
    WINDOWS_DRIVE_RE.test(baseDir) ||
    baseDir.startsWith("\\\\") ||
    baseDir.includes("\\");
  const sep = isWindows ? "\\" : "/";

  const baseNorm = baseDir.replace(/\\/g, "/");
  const relNorm = relativePath.replace(/\\/g, "/");

  let prefix = "";
  let baseParts;
  if (WINDOWS_DRIVE_RE.test(baseNorm)) {
    prefix = baseNorm.slice(0, 2);
    baseParts = baseNorm.slice(2).split("/").filter(Boolean);
  } else if (baseNorm.startsWith("//")) {
    const uncParts = baseNorm.slice(2).split("/").filter(Boolean);
    if (uncParts.length >= 2) {
      prefix = `//${uncParts[0]}/${uncParts[1]}`;
      baseParts = uncParts.slice(2);
    } else {
      prefix = "//";
      baseParts = uncParts;
    }
  } else if (baseNorm.startsWith("/")) {
    prefix = "/";
    baseParts = baseNorm.slice(1).split("/").filter(Boolean);
  } else {
    baseParts = baseNorm.split("/").filter(Boolean);
  }

  const stack = [...baseParts];
  for (const part of relNorm.split("/")) {
    if (!part || part === ".") {
      continue;
    }
    if (part === "..") {
      if (stack.length > 0) {
        stack.pop();
      }
      continue;
    }
    stack.push(part);
  }

  if (prefix === "/") {
    return `/${stack.join("/")}`;
  }
  if (prefix.startsWith("//")) {
    const uncRoot = prefix.replace(/\//g, sep);
    return stack.length > 0 ? `${uncRoot}${sep}${stack.join(sep)}` : uncRoot;
  }
  if (prefix) {
    return `${prefix}${sep}${stack.join(sep)}`;
  }
  return stack.join(sep);
}

/**
 * Resolves a Markdown image source to a local filesystem path when possible.
 * Returns null for remote, inline-data, empty, or unsafe scheme URLs.
 * Go still runs the canonical access check when the image is requested.
 *
 * @param {string} docFolder
 * @param {string} rawSrc
 * @returns {string | null}
 */
export function resolveLocalImagePath(docFolder, rawSrc) {
  const src = cleanTarget(rawSrc);
  if (!src || src.startsWith("#") || isRemoteUrl(src)) {
    return null;
  }

  if (src.startsWith(LOCAL_IMAGE_ROUTE)) {
    return null;
  }

  const schemeMatch = src.match(SCHEME_RE);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    const isDrive = scheme.length === 1 && WINDOWS_DRIVE_RE.test(src);
    if (!isDrive) {
      return null;
    }
  }

  const stripped = safeDecode(stripQueryAndHash(src));
  if (!stripped) {
    return null;
  }

  // Already an absolute local path.
  if (
    WINDOWS_DRIVE_RE.test(stripped) ||
    stripped.startsWith("\\\\") ||
    stripped.startsWith("/")
  ) {
    return stripped;
  }

  if (!docFolder) {
    return null;
  }

  return joinAndNormalizePath(docFolder, stripped);
}

/**
 * Builds the internal Wails asset URL for a resolved local image path.
 * @param {string} localPath
 * @returns {string}
 */
export function toLocalImageUrl(localPath) {
  return `${LOCAL_IMAGE_ROUTE}?path=${encodeURIComponent(localPath)}`;
}

/**
 * Classifies a Markdown link target.
 * @param {string} rawHref
 * @returns {{ kind: "anchor" | "external" | "local" | "blocked", href: string }}
 */
export function classifyLink(rawHref) {
  const href = cleanTarget(rawHref);
  if (!href) {
    return { kind: "blocked", href: "" };
  }
  if (href.startsWith("#")) {
    return { kind: "anchor", href };
  }
  if (href.startsWith("//")) {
    return { kind: "blocked", href: "" };
  }
  const schemeMatch = href.match(SCHEME_RE);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    if (scheme === "http" || scheme === "https" || scheme === "mailto") {
      return { kind: "external", href };
    }
    return { kind: "blocked", href: "" };
  }
  return { kind: "local", href };
}

/**
 * Resolves a local Markdown link target relative to docFolder.
 * Returns null for anchors, external URLs, blocked schemes, or empty links.
 *
 * @param {string} docFolder
 * @param {string} rawHref
 * @returns {{ path: string, hash: string, isMarkdown: boolean } | null}
 */
export function resolveLocalDocumentPath(docFolder, rawHref) {
  const classified = classifyLink(rawHref);
  if (classified.kind !== "local") {
    return null;
  }

  const raw = classified.href;
  const hashIndex = raw.indexOf("#");
  const hash = hashIndex >= 0 ? safeDecode(raw.slice(hashIndex + 1)) : "";
  const withoutHash = hashIndex >= 0 ? raw.slice(0, hashIndex) : raw;
  const stripped = safeDecode(stripQueryAndHash(withoutHash));
  if (!stripped) {
    return null;
  }

  let resolved = null;
  if (
    WINDOWS_DRIVE_RE.test(stripped) ||
    stripped.startsWith("\\\\") ||
    stripped.startsWith("/")
  ) {
    resolved = stripped;
  } else if (docFolder) {
    resolved = joinAndNormalizePath(docFolder, stripped);
  }
  if (!resolved) {
    return null;
  }

  const isMarkdown = /\.(?:md|markdown)$/i.test(resolved);
  return { path: resolved, hash, isMarkdown };
}

/**
 * Parses an Obsidian/wiki-style link body (`Page`, `Page|Alias`,
 * `Page#Heading`, `Page#Heading|Alias`, `#Heading|Alias`) into a display label
 * and href compatible with Prevu's local document and anchor link handlers.
 *
 * @param {string} rawInner
 * @returns {{ href: string, label: string, kind: "anchor" | "local" } | null}
 */
export function parseWikilink(rawInner) {
  const inner = typeof rawInner === "string" ? rawInner.trim() : "";
  if (!inner) {
    return null;
  }

  const pipeIndex = inner.indexOf("|");
  const rawTarget = (pipeIndex >= 0 ? inner.slice(0, pipeIndex) : inner).trim();
  const rawAlias = pipeIndex >= 0 ? inner.slice(pipeIndex + 1).trim() : "";
  if (!rawTarget) {
    return null;
  }

  const hashIndex = rawTarget.indexOf("#");
  const rawPage = (hashIndex >= 0 ? rawTarget.slice(0, hashIndex) : rawTarget).trim();
  const rawHash = hashIndex >= 0 ? rawTarget.slice(hashIndex + 1).trim() : "";
  const label = rawAlias || rawTarget;

  if (!rawPage) {
    if (!rawHash) {
      return null;
    }
    const slug = slugifyHeading(rawHash, new Map());
    return { href: `#${slug}`, label, kind: "anchor" };
  }

  // Reject scheme-like targets inside wikilinks.
  if (SCHEME_RE.test(rawPage) && !WINDOWS_DRIVE_RE.test(rawPage)) {
    return null;
  }

  const fileTarget = /\.(?:md|markdown)$/i.test(rawPage)
    ? rawPage
    : `${rawPage}.md`;
  const href = rawHash
    ? `${fileTarget}#${slugifyHeading(rawHash, new Map())}`
    : fileTarget;
  return { href, label, kind: "local" };
}

/**
 * Generates a stable, Unicode-friendly heading slug matching GitHub-style
 * anchor links (and deduplicating repeated headings in the same document).
 *
 * @param {string} text
 * @param {Map<string, number>} seen
 * @returns {string}
 */
export function slugifyHeading(text, seen) {
  const base = String(text ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]+/gu, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || "section";

  const count = seen.get(base) ?? 0;
  seen.set(base, count + 1);
  return count === 0 ? base : `${base}-${count}`;
}
