import { useCallback, useEffect, useState } from "react";

const HIGHLIGHT_ALL = "prevu-search";
const HIGHLIGHT_ACTIVE = "prevu-search-active";

export function supportsCustomHighlight() {
  return (
    typeof CSS !== "undefined" &&
    Boolean(CSS.highlights) &&
    typeof Highlight !== "undefined"
  );
}

function clearCustomHighlights() {
  if (!supportsCustomHighlight()) {
    return;
  }
  CSS.highlights.delete(HIGHLIGHT_ALL);
  CSS.highlights.delete(HIGHLIGHT_ACTIVE);
}

function unwrapMarkFallbacks(container) {
  if (!container) {
    return;
  }
  const marks = container.querySelectorAll("mark[data-search-match]");
  if (marks.length === 0) {
    return;
  }
  const parents = new Set();
  for (const mark of marks) {
    const parent = mark.parentNode;
    if (!parent) {
      continue;
    }
    parents.add(parent);
    parent.replaceChild(
      container.ownerDocument.createTextNode(mark.textContent ?? ""),
      mark,
    );
  }
  for (const parent of parents) {
    parent.normalize();
  }
}

function collectTextNodes(container) {
  const doc = container.ownerDocument;
  const filter =
    typeof NodeFilter !== "undefined" ? NodeFilter.SHOW_TEXT : 4;
  const walker = doc.createTreeWalker(container, filter);
  const segments = [];
  let offset = 0;

  let current = walker.nextNode();
  while (current) {
    const text = current.nodeValue ?? "";
    if (text.length > 0) {
      segments.push({
        node: current,
        start: offset,
        end: offset + text.length,
        text,
      });
      offset += text.length;
    }
    current = walker.nextNode();
  }
  return {
    segments,
    fullText: segments.map((s) => s.text).join(""),
  };
}

function findMatchOffsets(fullText, query) {
  const trimmed = query.trim();
  if (!trimmed) {
    return [];
  }
  const haystack = fullText.toLowerCase();
  const needle = trimmed.toLowerCase();
  const matches = [];
  let pos = 0;

  while (pos <= haystack.length - needle.length) {
    const found = haystack.indexOf(needle, pos);
    if (found < 0) {
      break;
    }
    matches.push({ start: found, end: found + needle.length });
    pos = found + needle.length;
  }
  return matches;
}

function locatePosition(segments, offset, isEnd = false) {
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (isEnd ? offset <= seg.end : offset < seg.end) {
      return { node: seg.node, offset: Math.max(0, offset - seg.start) };
    }
  }
  const last = segments[segments.length - 1];
  return { node: last.node, offset: last.text.length };
}

function buildRanges(doc, segments, matches) {
  return matches.map((match) => {
    const startPos = locatePosition(segments, match.start, false);
    const endPos = locatePosition(segments, match.end, true);
    const range = doc.createRange();
    range.setStart(startPos.node, startPos.offset);
    range.setEnd(endPos.node, endPos.offset);
    return range;
  });
}

function applyMarkFallback(container, segments, matches, activeIndex) {
  const doc = container.ownerDocument;
  const perNodeSlices = new Map();

  matches.forEach((match, matchIndex) => {
    for (const seg of segments) {
      if (seg.end <= match.start || seg.start >= match.end) {
        continue;
      }
      const localStart = Math.max(0, match.start - seg.start);
      const localEnd = Math.min(seg.text.length, match.end - seg.start);
      if (localEnd <= localStart) {
        continue;
      }
      let list = perNodeSlices.get(seg.node);
      if (!list) {
        list = [];
        perNodeSlices.set(seg.node, list);
      }
      list.push({ localStart, localEnd, matchIndex });
    }
  });

  let activeMark = null;
  for (const [node, slices] of perNodeSlices.entries()) {
    const text = node.nodeValue ?? "";
    const fragment = doc.createDocumentFragment();
    let cursor = 0;

    for (const slice of slices) {
      if (slice.localStart > cursor) {
        fragment.appendChild(
          doc.createTextNode(text.slice(cursor, slice.localStart)),
        );
      }
      const mark = doc.createElement("mark");
      mark.setAttribute("data-search-match", "true");
      if (slice.matchIndex === activeIndex) {
        mark.setAttribute("data-search-active", "true");
        if (!activeMark) {
          activeMark = mark;
        }
      }
      mark.textContent = text.slice(slice.localStart, slice.localEnd);
      fragment.appendChild(mark);
      cursor = slice.localEnd;
    }

    if (cursor < text.length) {
      fragment.appendChild(doc.createTextNode(text.slice(cursor)));
    }
    node.parentNode?.replaceChild(fragment, node);
  }

  return activeMark;
}

function scrollNodeIntoView(node) {
  const el =
    node && node.nodeType === 1 ? node : node?.parentElement ?? null;
  if (el && typeof el.scrollIntoView === "function") {
    el.scrollIntoView({ block: "center" });
  }
}

/**
 * Highlights matches for `query` inside `containerRef` using the CSS Custom
 * Highlight API when available, falling back to `<mark>` elements otherwise.
 *
 * @param {import("react").RefObject<HTMLElement | null>} containerRef
 * @param {string} query
 * @param {boolean} enabled
 * @param {unknown} refreshToken
 */
export function useSearch(containerRef, query, enabled, refreshToken) {
  const [matchCount, setMatchCount] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);

  const clampedIndex =
    matchCount === 0 ? 0 : Math.min(activeIndex, matchCount - 1);

  useEffect(() => {
    const container = containerRef.current;
    clearCustomHighlights();
    unwrapMarkFallbacks(container);

    if (!enabled || !container || !query.trim()) {
      setMatchCount(0);
      return undefined;
    }

    const { segments, fullText } = collectTextNodes(container);
    if (segments.length === 0) {
      setMatchCount(0);
      return undefined;
    }

    const matches = findMatchOffsets(fullText, query);
    setMatchCount(matches.length);
    if (matches.length === 0) {
      return undefined;
    }

    const effectiveIndex = Math.min(clampedIndex, matches.length - 1);

    if (supportsCustomHighlight()) {
      const ranges = buildRanges(container.ownerDocument, segments, matches);
      CSS.highlights.set(HIGHLIGHT_ALL, new Highlight(...ranges));
      const activeRange = ranges[effectiveIndex];
      if (activeRange) {
        CSS.highlights.set(HIGHLIGHT_ACTIVE, new Highlight(activeRange));
        scrollNodeIntoView(activeRange.startContainer);
      }
    } else {
      const activeMark = applyMarkFallback(
        container,
        segments,
        matches,
        effectiveIndex,
      );
      scrollNodeIntoView(activeMark);
    }

    return () => {
      clearCustomHighlights();
      unwrapMarkFallbacks(container);
    };
  }, [containerRef, query, enabled, clampedIndex, refreshToken]);

  const nextMatch = useCallback(() => {
    setActiveIndex((prev) => (matchCount <= 0 ? 0 : (prev + 1) % matchCount));
  }, [matchCount]);

  const prevMatch = useCallback(() => {
    setActiveIndex((prev) =>
      matchCount <= 0 ? 0 : (prev - 1 + matchCount) % matchCount,
    );
  }, [matchCount]);

  const resetActiveMatch = useCallback(() => {
    setActiveIndex(0);
  }, []);

  return {
    matchCount,
    activeIndex: clampedIndex,
    nextMatch,
    prevMatch,
    resetActiveMatch,
  };
}
