import styles from "./Viewer.module.css";

/**
 * Document column. Phase 1 shows the empty state; the Markdown pipeline
 * fills this from Phase 3.
 */
function Viewer() {
  return (
    <main className={styles.viewer} aria-label="Document">
      <div className={styles.empty}>
        <p className={styles.emptyTitle}>Open a Markdown file to preview it</p>
        <p className={styles.emptyText}>
          Prevu is read-only. It never changes your files.
        </p>
      </div>
    </main>
  );
}

export default Viewer;
