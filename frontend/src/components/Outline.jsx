import styles from "./Outline.module.css";

/**
 * Right column: document headings. Filled from Phase 6.
 */
function Outline() {
  return (
    <aside className={styles.outline} aria-label="Outline">
      <h2 className={styles.heading}>Outline</h2>
      <p className={styles.empty}>Headings will appear here</p>
    </aside>
  );
}

export default Outline;
