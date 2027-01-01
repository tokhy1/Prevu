import { useAppState } from "../state/AppState";
import styles from "./StatusBar.module.css";

/**
 * Bottom bar: file name, zoom level, and read-only marker.
 */
function StatusBar() {
  const { document, loadingDocument, settings } = useAppState();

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
      <span className={styles.meta}>
        <span className={styles.zoom}>{settings.zoom}%</span>
        <span className={styles.readOnly}>Read-only</span>
      </span>
    </footer>
  );
}

export default StatusBar;
