import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useSearch } from "../hooks/useSearch.js";
import { enhanceCodeBlocks } from "../markdown/enhance/code.js";
import { enhanceMathBlocks } from "../markdown/enhance/math.js";
import { enhanceMermaidBlocks } from "../markdown/enhance/mermaid.js";
import { resolveLocalDocumentPath } from "../markdown/paths.js";
import { isSamePath, pathKey } from "../state/appReducer.js";
import { useAppState } from "../state/AppState";
import { resolveShikiTheme, resolveThemeVariant } from "../themes/registry.js";
import SearchBar from "./SearchBar";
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

function escapeSelector(id) {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
    return CSS.escape(id);
  }
  return id.replace(/["\\]/g, "\\$&");
}

function scrollToElementId(container, id) {
  if (!container || !id) {
    return false;
  }
  const destination =
    container.querySelector(`#${escapeSelector(id)}`) ??
    container.querySelector(`#${escapeSelector(`user-content-${id}`)}`);
  if (destination && typeof destination.scrollIntoView === "function") {
    destination.scrollIntoView({ block: "start" });
    return true;
  }
  return false;
}

/**
 * Document column. Renders Markdown through markdown-it + DOMPurify, enforces
 * `dir="auto"` on text blocks, keeps code left-to-right, enhances code blocks
 * lazily with Shiki, supports in-document search, syncs the active outline
 * heading, preserves scroll position across live refreshes, and keeps the last
 * rendered content visible with a notice if the file is removed.
 */
function Viewer() {
  const {
    document,
    rendered,
    fileStatus,
    settings,
    themeVariant,
    previewTheme,
    searchOpen,
    searchQuery,
    scrollRequest,
    openDocument,
    setActiveHeadingId,
    requestExternalLink,
    showError,
  } = useAppState();
  const viewerRef = useRef(null);
  const markdownRef = useRef(null);
  const scrollPositionsRef = useRef(new Map());
  const prevDocPathRef = useRef("");
  const targetScrollRef = useRef(null);
  const [enhancedVersion, setEnhancedVersion] = useState(0);
  const prefersDark = usePrefersDark();

  const effectiveTheme = previewTheme?.theme ?? settings.theme;
  const effectiveVariant = resolveThemeVariant(
    effectiveTheme,
    previewTheme?.variant ?? themeVariant,
  );
  const shikiTheme = resolveShikiTheme(
    effectiveTheme,
    settings.codeTheme,
    prefersDark,
    effectiveVariant,
  );
  const isDarkAppearance = effectiveVariant === "dark";

  const searchRefreshToken = `${document?.path ?? ""}::${rendered?.html?.length ?? 0}::${enhancedVersion}`;
  const {
    matchCount,
    activeIndex,
    nextMatch,
    prevMatch,
    resetActiveMatch,
  } = useSearch(
    markdownRef,
    searchQuery,
    searchOpen && Boolean(document),
    searchRefreshToken,
  );

  const syncActiveHeading = useCallback(() => {
    const viewer = viewerRef.current;
    const container = markdownRef.current;
    const headings = rendered?.headings ?? [];
    if (!viewer || !container || headings.length === 0) {
      return;
    }

    const viewerTop =
      typeof viewer.getBoundingClientRect === "function"
        ? viewer.getBoundingClientRect().top
        : 0;
    let active = headings[0].id;
    for (const heading of headings) {
      const el =
        container.querySelector(`#${escapeSelector(heading.id)}`) ??
        container.querySelector(`#${escapeSelector(`user-content-${heading.id}`)}`);
      if (!el || typeof el.getBoundingClientRect !== "function") {
        continue;
      }
      if (el.getBoundingClientRect().top - viewerTop <= 48) {
        active = heading.id;
      } else {
        break;
      }
    }
    setActiveHeadingId(active);
  }, [rendered?.headings, setActiveHeadingId]);

  const docPath = document?.path ?? "";

  const handleScroll = useCallback(() => {
    const viewer = viewerRef.current;
    if (!viewer || !docPath) {
      return;
    }
    scrollPositionsRef.current.set(pathKey(docPath), viewer.scrollTop);
    targetScrollRef.current = null;
    syncActiveHeading();
  }, [docPath, syncActiveHeading]);

  useLayoutEffect(() => {
    const viewer = viewerRef.current;
    const nextPath = document?.path ?? "";
    const prevPath = prevDocPathRef.current;
    prevDocPathRef.current = nextPath;

    if (!viewer || !nextPath) {
      targetScrollRef.current = null;
      return;
    }

    const key = pathKey(nextPath);
    const sameFile = Boolean(prevPath && isSamePath(prevPath, nextPath));
    let desired = 0;
    if (sameFile) {
      desired = scrollPositionsRef.current.get(key) ?? viewer.scrollTop;
    } else if (settings.restoreScroll) {
      desired = scrollPositionsRef.current.get(key) ?? 0;
    }

    viewer.scrollTop = desired;
    targetScrollRef.current = desired > 0 ? desired : null;
  }, [document, settings.restoreScroll]);

  useEffect(() => {
    if (!scrollRequest?.id || !markdownRef.current) {
      return;
    }
    if (scrollToElementId(markdownRef.current, scrollRequest.id)) {
      targetScrollRef.current = null;
      setActiveHeadingId(scrollRequest.id);
    }
  }, [scrollRequest, rendered, setActiveHeadingId]);

  useEffect(() => {
    if (!rendered || !markdownRef.current) {
      return undefined;
    }
    let cancelled = false;
    syncActiveHeading();
    Promise.all([
      enhanceCodeBlocks(markdownRef.current, {
        shikiTheme,
        isCancelled: () => cancelled,
      }),
      enhanceMathBlocks(markdownRef.current, {
        isCancelled: () => cancelled,
      }),
      enhanceMermaidBlocks(markdownRef.current, {
        dark: isDarkAppearance,
        isCancelled: () => cancelled,
      }),
    ]).then(([didCode, didMath, didMermaid]) => {
      if (cancelled) {
        return;
      }
      if (didCode || didMath || didMermaid) {
        setEnhancedVersion((v) => v + 1);
        if (targetScrollRef.current !== null && viewerRef.current) {
          viewerRef.current.scrollTop = targetScrollRef.current;
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [rendered, shikiTheme, isDarkAppearance, syncActiveHeading]);

  const handleLinkClick = useCallback(
    (event) => {
      const target = event.target;
      if (!(target instanceof Element)) {
        return;
      }
      const anchor = target.closest("a");
      if (!anchor) {
        return;
      }
      event.preventDefault();

      if (anchor.getAttribute("data-blocked-link") === "true") {
        return;
      }

      const kind = anchor.getAttribute("data-link-kind");
      const href = anchor.getAttribute("href") ?? "";

      if (kind === "external") {
        requestExternalLink(href);
        return;
      }

      if (kind === "local") {
        const resolved = resolveLocalDocumentPath(document?.folder ?? "", href);
        if (resolved?.isMarkdown) {
          openDocument(resolved.path, { hash: resolved.hash });
        } else {
          showError({
            code: "DENIED",
            message: "Only Markdown files (.md, .markdown) can be opened.",
          });
        }
        return;
      }

      if (!href.startsWith("#") || href.length <= 1) {
        return;
      }
      let id = href.slice(1);
      try {
        id = decodeURIComponent(id);
      } catch {
        // Keep raw id when percent-decoding fails.
      }
      if (scrollToElementId(markdownRef.current, id)) {
        setActiveHeadingId(id);
      }
    },
    [
      document?.folder,
      openDocument,
      requestExternalLink,
      setActiveHeadingId,
      showError,
    ],
  );

  const isEmptyDocument =
    Boolean(document) &&
    document.content.trim() === "" &&
    (!rendered?.frontmatter || rendered.frontmatter.entries.length === 0);

  return (
    <main
      ref={viewerRef}
      className={styles.viewer}
      aria-label="Document"
      onScroll={handleScroll}
    >
      <SearchBar
        matchCount={matchCount}
        activeIndex={activeIndex}
        onNext={nextMatch}
        onPrev={prevMatch}
        onQueryReset={resetActiveMatch}
      />

      {document && rendered ? (
        <article className={styles.document} aria-label={document.name}>
          {fileStatus === "removed" ? (
            <p className={styles.removedNotice} role="status">
              File removed — showing the last loaded copy.
            </p>
          ) : null}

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
