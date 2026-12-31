import { FileText, FolderOpen } from "lucide-react";
import { useAppState } from "../state/AppState";
import styles from "./Toolbar.module.css";

/**
 * Top toolbar: brand, read-only badge and the open actions. Go shows the
 * native dialogs and grants access to what the user picks.
 */
function Toolbar() {
  const { pickFile, pickFolder } = useAppState();

  return (
    <header className={styles.toolbar}>
      <span className={styles.brand}>Prevu</span>
      <span className={styles.badge}>Read-only</span>
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.button}
          onClick={() => {
            pickFile();
          }}
        >
          <FileText size={15} aria-hidden="true" />
          Open file
        </button>
        <button
          type="button"
          className={styles.button}
          onClick={() => {
            pickFolder();
          }}
        >
          <FolderOpen size={15} aria-hidden="true" />
          Open folder
        </button>
      </div>
    </header>
  );
}

export default Toolbar;
