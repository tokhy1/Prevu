import { useEffect, useRef } from "react";
import { ChevronDown, ChevronUp, Search, X } from "lucide-react";
import { useAppState } from "../state/AppState";
import styles from "./SearchBar.module.css";

/**
 * In-document search bar with previous/next match navigation.
 *
 * @param {{
 *   matchCount: number,
 *   activeIndex: number,
 *   onNext: () => void,
 *   onPrev: () => void,
 *   onQueryReset: () => void,
 * }} props
 */
function SearchBar({
  matchCount,
  activeIndex,
  onNext,
  onPrev,
  onQueryReset,
}) {
  const { searchOpen, searchQuery, setSearchQuery, toggleSearch } = useAppState();
  const inputRef = useRef(null);

  useEffect(() => {
    if (searchOpen && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [searchOpen]);

  if (!searchOpen) {
    return null;
  }

  let statusText = "";
  if (searchQuery.trim()) {
    statusText =
      matchCount === 0 ? "0 matches" : `${activeIndex + 1} of ${matchCount}`;
  }

  return (
    <div className={styles.bar} role="search" aria-label="Find in document">
      <Search size={14} aria-hidden="true" className={styles.icon} />
      <input
        ref={inputRef}
        type="search"
        className={styles.input}
        aria-label="Search in document"
        placeholder="Find in document…"
        value={searchQuery}
        onChange={(event) => {
          onQueryReset();
          setSearchQuery(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            if (event.shiftKey) {
              onPrev();
            } else {
              onNext();
            }
          } else if (event.key === "Escape") {
            event.preventDefault();
            toggleSearch(false);
          }
        }}
      />
      {statusText ? (
        <span className={styles.count} aria-live="polite">
          {statusText}
        </span>
      ) : null}
      <button
        type="button"
        className={styles.navButton}
        aria-label="Previous match"
        title="Previous match (Shift+Enter)"
        disabled={matchCount === 0}
        onClick={onPrev}
      >
        <ChevronUp size={15} aria-hidden="true" />
      </button>
      <button
        type="button"
        className={styles.navButton}
        aria-label="Next match"
        title="Next match (Enter)"
        disabled={matchCount === 0}
        onClick={onNext}
      >
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      <button
        type="button"
        className={styles.navButton}
        aria-label="Close search"
        title="Close search (Esc)"
        onClick={() => {
          toggleSearch(false);
        }}
      >
        <X size={15} aria-hidden="true" />
      </button>
    </div>
  );
}

export default SearchBar;
