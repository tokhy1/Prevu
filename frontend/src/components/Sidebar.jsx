import { FileText } from "lucide-react";
import { isSamePath } from "../state/appReducer";
import { useAppState } from "../state/AppState";
import FolderTree from "./FolderTree";
import styles from "./Sidebar.module.css";

/**
 * Left column: the folder tree of allowed folders and the recent files.
 */
function Sidebar() {
  const {
    folders,
    recents,
    recentsLoaded,
    recentsError,
    document,
    openDocument,
  } = useAppState();

  let recentsContent;
  if (!recentsLoaded) {
    recentsContent = <p className={styles.empty}>Loading recent files…</p>;
  } else if (recents.length === 0) {
    recentsContent = (
      <p className={styles.empty}>
        {recentsError ? "Recent files could not be loaded." : "No recent files"}
      </p>
    );
  } else {
    recentsContent = (
      <ul className={styles.recentList}>
        {recents.map((recent) => {
          const active = document !== null && isSamePath(document.path, recent.path);
          return (
            <li key={recent.path}>
              <button
                type="button"
                className={styles.recent}
                data-active={active ? "true" : undefined}
                aria-current={active ? "true" : undefined}
                title={recent.path}
                onClick={() => {
                  openDocument(recent.path);
                }}
              >
                <FileText
                  size={14}
                  aria-hidden="true"
                  className={styles.recentIcon}
                />
                <span className={styles.recentText}>
                  <span className={styles.recentName} dir="auto">
                    {recent.name}
                  </span>
                  <span className={styles.recentFolder} dir="auto">
                    {recent.folder}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <aside className={styles.sidebar} aria-label="Files">
      <section className={styles.section} aria-label="Folder">
        <h2 className={styles.heading}>Folder</h2>
        {folders.length === 0 ? (
          <p className={styles.empty}>No folder open</p>
        ) : (
          <FolderTree />
        )}
      </section>
      <section className={styles.section} aria-label="Recent">
        <h2 className={styles.heading}>Recent</h2>
        {recentsContent}
      </section>
    </aside>
  );
}

export default Sidebar;
