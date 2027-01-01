import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { enhanceCodeBlocks } from "../markdown/enhance/code.js";
import { renderMarkdown } from "../markdown/render.js";
import { useAppState } from "../state/AppState";
import { resolveShikiTheme } from "../themes/registry.js";
import styles from "./Viewer.module.css";

function usePrefersDark() {
  const [prefersDark, setPrefersDark] = useState(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return false;
    }
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return undefined;
    }
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (event) => {
      setPrefersDark(event.matches);
    };
    media.addEventListener("change", onChange);
    return () => {
      media.removeEventListener("change", onChange);
    };
  }, []);

  return prefersDark;
}

/**
 * Document column. Renders Markdown through markdown-it + DOMPurify, enforces
 * `dir="auto"` on text blocks, keeps code left-to-right, enhances code blocks
 * lazily with Shiki, and prevents direct WebView navigation from document links.
 */
function Viewer() {
  const { document, settings } = useAppState();
  const markdownRef = useRef(null);
  const prefersDark = usePrefersDark();

  const rendered = useMemo(() => {
    if (!document) {
      return null;
    }
    return renderMarkdown(document.content, { docFolder: document.folder });
  }, [document]);

  const shikiTheme = resolveShikiTheme(
    settings.theme,
    settings.codeTheme,
    prefersDark,
  );

  useEffect(() => {
    if (!rendered || !markdownRef.current) {
      return undefined;
    }
    let cancelled = false;
    enhanceCodeBlocks(markdownRef.current, {
      shikiTheme,
      isCancelled: () => cancelled,
    });
    return () => {
      cancelled = true;
    };
  }, [rendered, shikiTheme]);

  const handleLinkClick = useCallback((event) => {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }
    const anchor = target.closest("a");
    if (!anchor) {
      return;
    }
    event.preventDefault();

    const href = anchor.getAttribute("href") ?? "";
    if (!href.startsWith("#") || href.length <= 1) {
      return;
    }

    let id = href.slice(1);
    try {
      id = decodeURIComponent(id);
    } catch {
      // Keep raw id when percent-decoding fails.
    }
    const container = markdownRef.current;
    if (!container) {
      return;
    }
    const escaped =
      typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(id)
        : id.replace(/["\\]/g, "\\$&");
    const destination = container.querySelector(`#${escaped}`);
    if (destination && typeof destination.scrollIntoView === "function") {
      destination.scrollIntoView({ block: "start" });
    }
  }, []);

  const isEmptyDocument =
    Boolean(document) &&
    document.content.trim() === "" &&
    (!rendered?.frontmatter || rendered.frontmatter.entries.length === 0);

  return (
    <main className={styles.viewer} aria-label="Document">
      {document && rendered ? (
        <article className={styles.document} aria-label={document.name}>
          {rendered.frontmatter && rendered.frontmatter.entries.length > 0 ? (
            <aside className={styles.frontmatter} aria-label="Document properties">
              <dl className={styles.frontmatterList}>
                {rendered.frontmatter.entries.map((entry, index) => (
                  <div
                    key={`${entry.key}-${index}`}
                    className={styles.frontmatterRow}
                  >
                    <dt className={styles.frontmatterKey}>{entry.key}</dt>
                    <dd className={styles.frontmatterValue} dir="auto">
                      {entry.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </aside>
          ) : null}

          {rendered.blockedRemoteImages > 0 ? (
            <p className={styles.notice} role="status">
              Remote images are blocked by default ({rendered.blockedRemoteImages}{" "}
              blocked).
            </p>
          ) : null}

          {isEmptyDocument ? (
            <p className={styles.emptyFile}>This file is empty.</p>
          ) : (
            <div
              ref={markdownRef}
              className={styles.markdown}
              data-line-numbers={settings.lineNumbers ? "true" : undefined}
              data-line-wrap={settings.lineWrap ? "true" : undefined}
              onClick={handleLinkClick}
              dangerouslySetInnerHTML={{ __html: rendered.html }}
            />
          )}
        </article>
      ) : (
        <div className={styles.empty}>
          <p className={styles.emptyTitle}>Open a Markdown file to preview it</p>
          <p className={styles.emptyText}>
            Prevu is read-only. It never changes your files.
          </p>
        </div>
      )}
    </main>
  );
}

export default Viewer;
