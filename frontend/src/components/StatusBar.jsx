import styles from "./StatusBar.module.css";

/**
 * Bottom bar: file name, word count, reading time and zoom arrive with
 * their features.
 */
function StatusBar() {
  return (
    <footer className={styles.statusBar} aria-label="Status">
      <span>No file open</span>
      <span className={styles.readOnly}>Read-only</span>
    </footer>
  );
}

export default StatusBar;
