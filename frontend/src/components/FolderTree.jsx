import {
  ChevronDown,
  ChevronRight,
  FileText,
  Folder,
  RotateCw,
} from "lucide-react";
import { folderDisplayName, isSamePath, pathKey } from "../state/appReducer";
import { useAppState } from "../state/AppState";
import styles from "./FolderTree.module.css";

/**
 * Lazy folder tree for the allowed folders. A folder's contents are requested
 * only when it is expanded.
 */
function FolderTree() {
  const { folders } = useAppState();

  return (
    <ul className={styles.tree} aria-label="Folders">
      {folders.map((folder) => (
        <FolderNode
          key={pathKey(folder)}
          path={folder}
          name={folderDisplayName(folder)}
        />
      ))}
    </ul>
  );
}

function FolderNode({ path, name }) {
  const {
    expanded,
    listings,
    toggleFolder,
    retryFolder,
    openDocument,
    document,
  } = useAppState();
  const key = pathKey(path);
  const isExpanded = Boolean(expanded[key]);
  const listing = listings[key];

  let children = null;
  if (isExpanded) {
    if (!listing || listing.status === "loading") {
      children = <p className={styles.note}>Loading…</p>;
    } else if (listing.status === "error") {
      children = (
        <div className={styles.errorRow}>
          <p className={styles.error} role="alert">
            {listing.error?.message || "Could not read this folder."}
          </p>
          <button
            type="button"
            className={styles.retry}
            onClick={() => {
              retryFolder(path);
            }}
          >
            <RotateCw size={12} aria-hidden="true" />
            Retry
          </button>
        </div>
      );
    } else if (listing.entries.length === 0) {
      children = <p className={styles.note}>No Markdown files</p>;
    } else {
      children = (
        <ul className={styles.list}>
          {listing.entries.map((entry) =>
            entry.isDir ? (
              <FolderNode
                key={pathKey(entry.path)}
                path={entry.path}
                name={entry.name}
              />
            ) : (
              <FileNode
                key={pathKey(entry.path)}
                entry={entry}
                document={document}
                openDocument={openDocument}
              />
            ),
          )}
        </ul>
      );
    }
  }

  return (
    <li className={styles.node}>
      <button
        type="button"
        className={styles.folderRow}
        aria-expanded={isExpanded}
        title={path}
        onClick={() => {
          toggleFolder(path);
        }}
      >
        {isExpanded ? (
          <ChevronDown size={14} aria-hidden="true" className={styles.chevron} />
        ) : (
          <ChevronRight size={14} aria-hidden="true" className={styles.chevron} />
        )}
        <Folder size={15} aria-hidden="true" className={styles.folderIcon} />
        <span className={styles.label} dir="auto">
          {name}
        </span>
      </button>
      {isExpanded ? <div className={styles.children}>{children}</div> : null}
    </li>
  );
}

function FileNode({ entry, document, openDocument }) {
  const active = document !== null && isSamePath(document.path, entry.path);
  return (
    <li className={styles.node}>
      <button
        type="button"
        className={styles.fileRow}
        data-active={active ? "true" : undefined}
        aria-current={active ? "true" : undefined}
        title={entry.path}
        onClick={() => {
          openDocument(entry.path);
        }}
      >
        <FileText size={15} aria-hidden="true" className={styles.fileIcon} />
        <span className={styles.label} dir="auto">
          {entry.name}
        </span>
      </button>
    </li>
  );
}

export default FolderTree;
