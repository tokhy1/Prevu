import { useAppState } from "../state/AppState";
import styles from "./Viewer.module.css";

/**
 * Document column. Until the Markdown pipeline arrives in Phase 3 the file is
 * shown as plain read-only text; React escapes it, so no HTML is inserted.
 * dir="auto" lets right-to-left documents (such as Arabic) read correctly.
 */
function Viewer() {
  const { document } = useAppState();

  return (
    <main className={styles.viewer} aria-label="Document">
      {document ? (
        <article className={styles.document} aria-label={document.name}>
          <div className={styles.content} dir="auto">
            {document.content}
          </div>
        </article>
      ) : (
        <div className={styles.empty}>
          <p className={styles.emptyTitle}>Open a Markdown file to preview it</p>
          <p className={styles.emptyText}>
            Prevu is read-only. It never changes your files.
          </p>
        </div>
      )}
    </main>
  );
}

export default Viewer;
