import { AlertCircle, X } from "lucide-react";
import { useAppState } from "../state/AppState";
import styles from "./ErrorBanner.module.css";

/**
 * Shows the latest error from the backend and lets the user dismiss it.
 */
function ErrorBanner() {
  const { error, dismissError } = useAppState();
  if (!error) {
    return null;
  }

  return (
    <div className={styles.banner} role="alert" data-code={error.code}>
      <AlertCircle size={16} aria-hidden="true" className={styles.icon} />
      <p className={styles.message} dir="auto">
        {error.message}
      </p>
      <button
        type="button"
        className={styles.dismiss}
        aria-label="Dismiss error"
        onClick={dismissError}
      >
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  );
}

export default ErrorBanner;
