import styles from "./Toolbar.module.css";

/**
 * Top toolbar. Phase 1 renders the brand; buttons arrive with the features
 * they control.
 */
function Toolbar() {
  return (
    <header className={styles.toolbar}>
      <span className={styles.brand}>Prevu</span>
      <span className={styles.badge}>Read-only</span>
    </header>
  );
}

export default Toolbar;
