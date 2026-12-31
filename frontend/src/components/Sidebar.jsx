import styles from "./Sidebar.module.css";

/**
 * Left column: folder tree and recent files. Placeholders until Phase 2
 * wires the backend.
 */
function Sidebar() {
  return (
    <aside className={styles.sidebar} aria-label="Files">
      <section className={styles.section}>
        <h2 className={styles.heading}>Folder</h2>
        <p className={styles.empty}>No folder open</p>
      </section>
      <section className={styles.section}>
        <h2 className={styles.heading}>Recent</h2>
        <p className={styles.empty}>No recent files</p>
      </section>
    </aside>
  );
}

export default Sidebar;
