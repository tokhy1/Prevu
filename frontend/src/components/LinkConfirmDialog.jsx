import { ExternalLink, X } from "lucide-react";
import { useAppState } from "../state/AppState";
import styles from "./LinkConfirmDialog.module.css";

/**
 * Confirmation dialog before opening an external link in the OS browser.
 */
function LinkConfirmDialog() {
  const { pendingExternalUrl, confirmExternalLink, cancelExternalLink } =
    useAppState();

  if (!pendingExternalUrl) {
    return null;
  }

  return (
    <div
      className={styles.backdrop}
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          cancelExternalLink();
        }
      }}
    >
      <section
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-label="Open external link"
      >
        <header className={styles.header}>
          <h2 className={styles.title}>Open external link?</h2>
          <button
            type="button"
            className={styles.closeButton}
            aria-label="Close"
            onClick={cancelExternalLink}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </header>
        <div className={styles.body}>
          <p className={styles.prompt}>
            Prevu will ask your system browser to open this link:
          </p>
          <p className={styles.url} dir="ltr">
            {pendingExternalUrl}
          </p>
        </div>
        <footer className={styles.footer}>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={cancelExternalLink}
          >
            Cancel
          </button>
          <button
            type="button"
            className={styles.primaryButton}
            onClick={() => {
              confirmExternalLink();
            }}
          >
            <ExternalLink size={14} aria-hidden="true" />
            Open in browser
          </button>
        </footer>
      </section>
    </div>
  );
}

export default LinkConfirmDialog;
