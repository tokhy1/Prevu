import { useAppState } from "../state/AppState";
import styles from "./StatusBar.module.css";

/**
 * Bottom bar: file name and read-only marker. Word count, reading time and
 * zoom arrive with their features.
 */
function StatusBar() {
  const { document, loadingDocument } = useAppState();

  let label = "No file open";
  if (loadingDocument) {
    label = "Opening…";
  } else if (document) {
    label = document.name;
  }

  return (
    <footer className={styles.statusBar} aria-label="Status">
      <span className={styles.fileName} dir="auto" title={document?.path}>
        {label}
      </span>
      <span className={styles.readOnly}>Read-only</span>
    </footer>
  );
}

export default StatusBar;
