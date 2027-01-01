import { useAppState } from "../state/AppState";
import styles from "./Outline.module.css";

/**
 * Right column: clickable table of contents extracted from document headings.
 */
function Outline() {
  const { document, rendered, activeHeadingId, jumpToHeading } = useAppState();
  const headings = rendered?.headings ?? [];

  let content;
  if (!document) {
    content = <p className={styles.empty}>Headings will appear here</p>;
  } else if (headings.length === 0) {
    content = <p className={styles.empty}>No headings</p>;
  } else {
    const minLevel = Math.min(...headings.map((h) => h.level));
    content = (
      <nav aria-label="Document headings">
        <ul className={styles.list}>
          {headings.map((heading) => {
            const depth = Math.max(0, heading.level - minLevel);
            const active = activeHeadingId === heading.id;
            return (
              <li key={heading.id} className={styles.item}>
                <button
                  type="button"
                  className={styles.link}
                  style={{ paddingInlineStart: `${8 + depth * 12}px` }}
                  data-active={active ? "true" : undefined}
                  aria-current={active ? "location" : undefined}
                  title={heading.text}
                  onClick={() => {
                    jumpToHeading(heading.id);
                  }}
                >
                  <span className={styles.label} dir="auto">
                    {heading.text}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    );
  }

  return (
    <aside className={styles.outline} aria-label="Outline">
      <h2 className={styles.heading}>Outline</h2>
      {content}
    </aside>
  );
}

export default Outline;
