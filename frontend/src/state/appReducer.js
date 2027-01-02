import {
  DEFAULT_SETTINGS,
  loadFavoriteThemes,
  loadThemeFromStorage,
  normalizeSettings,
} from "./settings.js";
import { resolveThemeVariant } from "../themes/registry.js";

/**
 * Pure state helpers and reducer for the application.
 *
 * @typedef {import("../services/backend.js").DocumentData} DocumentData
 * @typedef {import("../services/backend.js").DirEntry} DirEntry
 * @typedef {import("../services/backend.js").RecentFile} RecentFile
 * @typedef {import("../services/backend.js").AppSettings} AppSettings
 *
 * @typedef {Object} FileError
 * @property {string} code
 * @property {string} message
 *
 * @typedef {Object} FolderListing
 * @property {"loading" | "loaded" | "error"} status
 * @property {DirEntry[]} entries
 * @property {FileError | null} error
 *
 * @typedef {Object} AppState
 * @property {DocumentData | null} document
 * @property {"removed" | null} fileStatus
 * @property {boolean} loadingDocument
 * @property {FileError | null} error
 * @property {string[]} folders          Root folders shown in the sidebar.
 * @property {Record<string, string>} expanded  pathKey -> original folder path.
 * @property {Record<string, FolderListing>} listings  pathKey -> cached listing.
 * @property {RecentFile[]} recents
 * @property {boolean} recentsLoaded
 * @property {FileError | null} recentsError
 * @property {number} openRequest        Latest document read request id.
 * @property {string[]} history          Opened document paths for Back/Forward.
 * @property {number} historyIndex
 * @property {boolean} searchOpen
 * @property {string} searchQuery
 * @property {string | null} pendingExternalUrl
 * @property {string} activeHeadingId
 * @property {{ id: string, nonce: number } | null} scrollRequest
 * @property {AppSettings} settings
 * @property {boolean} settingsLoaded
 * @property {boolean} settingsOpen
 */

const FALLBACK_MESSAGE = "Something went wrong.";
const MAX_RECENTS = 10;
const MAX_HISTORY = 50;

/**
 * Converts any thrown value into the plain error shape the UI renders.
 * @param {unknown} error
 * @returns {FileError}
 */
export function toErrorInfo(error) {
  const code =
    error && typeof error === "object" && typeof error.code === "string" && error.code
      ? error.code
      : "IO";
  const rawMessage =
    error && typeof error === "object" && typeof error.message === "string"
      ? error.message.trim()
      : "";
  return { code, message: rawMessage || FALLBACK_MESSAGE };
}

function normalizeSlashes(path) {
  return String(path ?? "").replace(/\\/g, "/");
}

/**
 * Normalises a path for display-independent comparisons without touching the
 * real path sent to Go.
 * @param {string} path
 */
export function normalizePath(path) {
  let value = normalizeSlashes(path);
  while (value.length > 1 && value.endsWith("/")) {
    value = value.slice(0, -1);
  }
  return value;
}

/**
 * Comparison key for a path. Windows-like paths compare case-insensitively.
 * @param {string} path
 */
export function pathKey(path) {
  const normalized = normalizePath(path);
  const windowsLike =
    /^[a-zA-Z]:(?:\/|$)/.test(normalized) || normalized.startsWith("//");
  return windowsLike ? normalized.toLowerCase() : normalized;
}

/**
 * @param {string} a
 * @param {string} b
 */
export function isSamePath(a, b) {
  return pathKey(a) === pathKey(b);
}

/**
 * True when target is root itself or inside root. Sibling prefixes such as
 * /docs2 do not match /docs.
 * @param {string} root
 * @param {string} target
 */
export function isWithinPath(root, target) {
  if (!root || !target) {
    return false;
  }
  const rootKey = pathKey(root);
  const targetKey = pathKey(target);
  if (rootKey === targetKey) {
    return true;
  }
  if (rootKey === "/") {
    return targetKey.startsWith("/");
  }
  return targetKey.startsWith(`${rootKey}/`);
}

/**
 * Adds a root folder unless an existing root already covers it. A new parent
 * root replaces roots nested inside it.
 * @param {string[]} folders
 * @param {string} path
 * @returns {string[]}
 */
export function addRoot(folders, path) {
  if (!path) {
    return folders;
  }
  const covering = folders.find((root) => isWithinPath(root, path));
  if (covering) {
    // path is already reachable. Drop roots nested inside it, keeping the
    // root that covers it.
    return folders.filter(
      (root) => root === covering || !isWithinPath(path, root),
    );
  }
  const next = folders.filter((root) => !isWithinPath(path, root));
  next.push(path);
  return next;
}

/**
 * Returns the folders between root and folder, inclusive of folder, using the
 * separator style of root.
 * @param {string} root
 * @param {string} folder
 * @returns {string[]}
 */
export function ancestorFolders(root, folder) {
  if (!isWithinPath(root, folder) || isSamePath(root, folder)) {
    return [];
  }
  const rootKey = normalizePath(root);
  const folderKey = normalizePath(folder);
  if (rootKey === "/") {
    const parts = folderKey.split("/").filter(Boolean);
    const result = [];
    let current = "";
    for (const part of parts) {
      current = `${current}/${part}`;
      result.push(current);
    }
    return result;
  }
  const relative = folderKey.slice(rootKey.length).replace(/^\/+/, "");
  if (!relative) {
    return [];
  }
  const separator = root.includes("\\") ? "\\" : "/";
  const base = root.replace(/[\\/]+$/, "");
  const result = [];
  let current = base;
  for (const part of relative.split("/").filter(Boolean)) {
    current = `${current}${separator}${part}`;
    result.push(current);
  }
  return result;
}

/**
 * Returns the folders and expanded map needed to show folder in the tree.
 * @param {{ folders: string[], expanded: Record<string, string> }} state
 * @param {string} folder
 */
export function revealFolder(state, folder) {
  if (!folder) {
    return { folders: state.folders, expanded: state.expanded };
  }
  const folders = addRoot(state.folders, folder);
  const root = folders.find((candidate) => isWithinPath(candidate, folder));
  if (!root) {
    return { folders, expanded: state.expanded };
  }
  const expanded = { ...state.expanded };
  expanded[pathKey(root)] = root;
  for (const ancestor of ancestorFolders(root, folder)) {
    expanded[pathKey(ancestor)] = ancestor;
  }
  return { folders, expanded };
}

/**
 * A readable name for a root folder path.
 * @param {string} path
 */
export function folderDisplayName(path) {
  const normalized = normalizePath(path);
  if (normalized === "/") {
    return "/";
  }
  const parts = normalized.split("/").filter(Boolean);
  const last = parts[parts.length - 1];
  if (!last) {
    return String(path ?? "");
  }
  if (/^[a-zA-Z]:$/.test(last)) {
    return `${last}${String(path).includes("\\") ? "\\" : "/"}`;
  }
  return last;
}

/**
 * @returns {AppState}
 */
export function createInitialState() {
  const stored = loadThemeFromStorage();
  const initialTheme = stored.theme ?? DEFAULT_SETTINGS.theme;
  return {
    document: null,
    fileStatus: null,
    loadingDocument: false,
    error: null,
    folders: [],
    expanded: {},
    listings: {},
    recents: [],
    recentsLoaded: false,
    recentsError: null,
    openRequest: 0,
    history: [],
    historyIndex: -1,
    searchOpen: false,
    searchQuery: "",
    pendingExternalUrl: null,
    activeHeadingId: "",
    scrollRequest: null,
    settings: { ...DEFAULT_SETTINGS, theme: initialTheme },
    themeVariant: resolveThemeVariant(initialTheme, stored.variant ?? undefined),
    favoriteThemes: loadFavoriteThemes(),
    themeStudioOpen: false,
    previewTheme: null,
    settingsLoaded: false,
    settingsOpen: false,
  };
}

/**
 * @param {AppState} state
 * @param {any} action
 * @returns {AppState}
 */
export function appReducer(state, action) {
  switch (action.type) {
    case "document/openStarted":
      return {
        ...state,
        openRequest: action.requestId,
        loadingDocument: true,
        error: null,
      };

    case "document/opened": {
      if (action.requestId !== state.openRequest) {
        return state;
      }
      const revealed = revealFolder(state, action.document.folder);
      let history = state.history;
      let historyIndex = state.historyIndex;

      if (typeof action.historyIndex === "number") {
        historyIndex = Math.max(
          0,
          Math.min(history.length - 1, action.historyIndex),
        );
      } else {
        const current = historyIndex >= 0 ? history[historyIndex] : "";
        if (!current || !isSamePath(current, action.document.path)) {
          const next = history.slice(0, historyIndex + 1);
          next.push(action.document.path);
          if (next.length > MAX_HISTORY) {
            next.shift();
          }
          history = next;
          historyIndex = next.length - 1;
        }
      }

      return {
        ...state,
        document: action.document,
        fileStatus: null,
        loadingDocument: false,
        error: null,
        folders: revealed.folders,
        expanded: revealed.expanded,
        history,
        historyIndex,
        activeHeadingId: "",
        scrollRequest: action.scrollRequest ?? null,
      };
    }

    case "document/refreshed": {
      if (!state.document || !isSamePath(state.document.path, action.document.path)) {
        return state;
      }
      return {
        ...state,
        document: action.document,
        fileStatus: null,
        error: null,
      };
    }

    case "document/removed": {
      if (!state.document) {
        return state;
      }
      if (action.path && !isSamePath(state.document.path, action.path)) {
        return state;
      }
      return state.fileStatus === "removed"
        ? state
        : { ...state, fileStatus: "removed" };
    }

    case "document/openFailed":
      if (action.requestId !== state.openRequest) {
        return state;
      }
      return {
        ...state,
        loadingDocument: false,
        error: action.error,
      };

    case "folder/rootAdded": {
      if (!action.path) {
        return state;
      }
      return {
        ...state,
        folders: addRoot(state.folders, action.path),
        expanded: {
          ...state.expanded,
          [pathKey(action.path)]: action.path,
        },
      };
    }

    case "folder/toggled": {
      const key = pathKey(action.path);
      const expanded = { ...state.expanded };
      if (expanded[key]) {
        delete expanded[key];
        return { ...state, expanded };
      }
      expanded[key] = action.path;
      // Re-opening a folder that failed to load tries again.
      if (state.listings[key]?.status === "error") {
        const listings = { ...state.listings };
        delete listings[key];
        return { ...state, expanded, listings };
      }
      return { ...state, expanded };
    }

    case "folder/listLoaded": {
      const key = pathKey(action.path);
      const listings = {
        ...state.listings,
        [key]: { status: "loaded", entries: action.entries, error: null },
      };
      return { ...state, listings };
    }

    case "folder/listFailed": {
      const key = pathKey(action.path);
      const listings = {
        ...state.listings,
        [key]: { status: "error", entries: [], error: action.error },
      };
      return { ...state, listings };
    }

    case "folder/retry": {
      const key = pathKey(action.path);
      if (!state.listings[key]) {
        return state;
      }
      const listings = { ...state.listings };
      delete listings[key];
      return { ...state, listings };
    }

    case "recents/loaded": {
      const recents = Array.isArray(action.recents)
        ? action.recents.slice(0, MAX_RECENTS)
        : [];
      return {
        ...state,
        recents,
        recentsLoaded: true,
        recentsError: null,
      };
    }

    case "recents/failed":
      return {
        ...state,
        recentsLoaded: true,
        recentsError: action.error,
      };

    case "error/set":
      return { ...state, error: action.error };

    case "error/cleared":
      return state.error === null ? state : { ...state, error: null };

    case "settings/loaded":
      return {
        ...state,
        settings: normalizeSettings(action.settings),
        settingsLoaded: true,
      };

    case "settings/updated":
      return {
        ...state,
        settings: normalizeSettings({ ...state.settings, ...action.patch }),
      };

    case "settings/synced":
      return {
        ...state,
        settings: normalizeSettings(action.settings),
      };

    case "settings/toggled":
      return {
        ...state,
        settingsOpen:
          typeof action.open === "boolean" ? action.open : !state.settingsOpen,
      };

    case "themeStudio/toggled": {
      const open =
        typeof action.open === "boolean"
          ? action.open
          : !state.themeStudioOpen;
      return {
        ...state,
        themeStudioOpen: open,
        previewTheme: open ? state.previewTheme : null,
      };
    }

    case "theme/variantChanged":
      return {
        ...state,
        themeVariant: resolveThemeVariant(
          action.theme ?? state.settings.theme,
          action.variant,
        ),
      };

    case "theme/previewChanged":
      return {
        ...state,
        previewTheme: action.preview
          ? {
              theme: action.preview.theme,
              variant: resolveThemeVariant(
                action.preview.theme,
                action.preview.variant,
              ),
            }
          : null,
      };

    case "theme/favoritesChanged":
      return {
        ...state,
        favoriteThemes: Array.isArray(action.favorites) ? action.favorites : [],
      };

    case "search/toggled": {
      const open =
        typeof action.open === "boolean" ? action.open : !state.searchOpen;
      return {
        ...state,
        searchOpen: open,
        searchQuery: open ? state.searchQuery : "",
      };
    }

    case "search/queryChanged":
      return {
        ...state,
        searchQuery: typeof action.query === "string" ? action.query : "",
      };

    case "link/confirmRequested":
      return {
        ...state,
        pendingExternalUrl:
          typeof action.url === "string" && action.url ? action.url : null,
      };

    case "link/confirmCleared":
      return state.pendingExternalUrl === null
        ? state
        : { ...state, pendingExternalUrl: null };

    case "outline/activeChanged":
      return state.activeHeadingId === action.id
        ? state
        : { ...state, activeHeadingId: action.id || "" };

    case "scroll/requested":
      return {
        ...state,
        scrollRequest: action.id
          ? { id: action.id, nonce: action.nonce }
          : null,
      };

    default:
      return state;
  }
}
