import { useAppState } from "../state/AppState";
import styles from "./StatusBar.module.css";

/**
 * Bottom bar: file name, removed indicator, word count, reading time, zoom
 * level, and read-only marker.
 */
function StatusBar() {
  const { document, rendered, fileStatus, loadingDocument, settings } =
    useAppState();

  let label = "No file open";
  if (loadingDocument) {
    label = "Opening…";
  } else if (document) {
    label = document.name;
  }

  const wordCount = rendered?.wordCount ?? 0;
  const readingMinutes = rendered?.readingMinutes ?? 0;

  return (
    <footer className={styles.statusBar} aria-label="Status">
      <span className={styles.fileName} dir="auto" title={document?.path}>
        {label}
      </span>
      <span className={styles.meta}>
        {fileStatus === "removed" ? (
          <span className={styles.removed}>File removed</span>
        ) : null}
        {document && rendered ? (
          <>
            <span className={styles.stat}>
              {wordCount} {wordCount === 1 ? "word" : "words"}
            </span>
            <span className={styles.stat}>
              {readingMinutes} min read
            </span>
          </>
        ) : null}
        <span className={styles.zoom}>{settings.zoom}%</span>
        <span className={styles.readOnly}>Read-only</span>
      </span>
    </footer>
  );
}

export default StatusBar;
