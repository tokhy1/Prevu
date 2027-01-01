import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
} from "react";
import { renderMarkdown } from "../markdown/render.js";
import * as backend from "../services/backend.js";
import { THEMES } from "../themes/registry.js";
import {
  appReducer,
  createInitialState,
  isSamePath,
  pathKey,
  toErrorInfo,
} from "./appReducer.js";
import { applySettingsToDocument, normalizeSettings } from "./settings.js";

const AppStateContext = createContext(null);

/**
 * Holds the application state and the async actions that talk to the Go
 * backend. Folder listings are fetched lazily, only when a folder is expanded.
 */
export function AppStateProvider({ children }) {
  const [state, dispatch] = useReducer(appReducer, undefined, createInitialState);
  const openRequestRef = useRef(0);
  const saveRequestRef = useRef(0);
  const scrollNonceRef = useRef(0);
  const inFlightLists = useRef(new Set());
  const settingsRef = useRef(state.settings);
  const currentDocPathRef = useRef("");
  const historyRef = useRef({ items: state.history, index: state.historyIndex });
  const didAutoOpenRef = useRef(false);

  const rendered = useMemo(() => {
    if (!state.document) {
      return null;
    }
    return renderMarkdown(state.document.content, {
      docFolder: state.document.folder,
    });
  }, [state.document]);

  const refreshRecents = useCallback(async () => {
    try {
      const recents = await backend.recentFiles();
      dispatch({ type: "recents/loaded", recents });
    } catch (error) {
      dispatch({ type: "recents/failed", error: toErrorInfo(error) });
    }
  }, []);

  const openDocument = useCallback(
    async (rawPath, options = {}) => {
      const path = typeof rawPath === "string" ? rawPath : "";
      if (!path) {
        return;
      }
      const hash = typeof options.hash === "string" ? options.hash.trim() : "";
      const historyIndex =
        typeof options.historyIndex === "number"
          ? options.historyIndex
          : undefined;

      const requestId = ++openRequestRef.current;
      dispatch({ type: "document/openStarted", requestId });
      try {
        const document = await backend.readDocument(path);
        const scrollRequest = hash
          ? { id: hash, nonce: ++scrollNonceRef.current }
          : null;
        dispatch({
          type: "document/opened",
          requestId,
          document,
          historyIndex,
          scrollRequest,
        });
      } catch (error) {
        dispatch({
          type: "document/openFailed",
          requestId,
          error: toErrorInfo(error),
        });
      } finally {
        // The backend records the open and prunes missing files; mirror that.
        refreshRecents();
      }
    },
    [refreshRecents],
  );

  const pickFile = useCallback(async () => {
    try {
      const path = await backend.pickFile();
      if (!path) {
        return;
      }
      await openDocument(path);
    } catch (error) {
      dispatch({ type: "error/set", error: toErrorInfo(error) });
    }
  }, [openDocument]);

  const pickFolder = useCallback(async () => {
    try {
      const path = await backend.pickFolder();
      if (!path) {
        return;
      }
      dispatch({ type: "folder/rootAdded", path });
      dispatch({ type: "error/cleared" });
    } catch (error) {
      dispatch({ type: "error/set", error: toErrorInfo(error) });
    }
  }, []);

  const toggleFolder = useCallback((path) => {
    if (!path) {
      return;
    }
    dispatch({ type: "folder/toggled", path });
  }, []);

  const retryFolder = useCallback((path) => {
    if (!path) {
      return;
    }
    dispatch({ type: "folder/retry", path });
  }, []);

  const dismissError = useCallback(() => {
    dispatch({ type: "error/cleared" });
  }, []);

  const showError = useCallback((error) => {
    dispatch({ type: "error/set", error: toErrorInfo(error) });
  }, []);

  const updateSettings = useCallback(async (patch) => {
    if (!patch || typeof patch !== "object") {
      return;
    }
    const next = normalizeSettings({ ...settingsRef.current, ...patch });
    settingsRef.current = next;
    dispatch({ type: "settings/updated", patch: next });

    const requestId = ++saveRequestRef.current;
    try {
      const saved = await backend.saveSettings(next);
      if (requestId === saveRequestRef.current) {
        settingsRef.current = saved;
        dispatch({ type: "settings/synced", settings: saved });
      }
    } catch (error) {
      dispatch({ type: "error/set", error: toErrorInfo(error) });
    }
  }, []);

  const resetSettings = useCallback(async () => {
    const requestId = ++saveRequestRef.current;
    try {
      const defaults = await backend.resetSettings();
      if (requestId === saveRequestRef.current) {
        settingsRef.current = defaults;
        dispatch({ type: "settings/synced", settings: defaults });
      }
    } catch (error) {
      dispatch({ type: "error/set", error: toErrorInfo(error) });
    }
  }, []);

  const toggleSettings = useCallback((open) => {
    dispatch({ type: "settings/toggled", open });
  }, []);

  const toggleSearch = useCallback((open) => {
    dispatch({ type: "search/toggled", open });
  }, []);

  const setSearchQuery = useCallback((query) => {
    dispatch({ type: "search/queryChanged", query });
  }, []);

  const goBack = useCallback(() => {
    const { items, index } = historyRef.current;
    if (index <= 0) {
      return;
    }
    const targetIndex = index - 1;
    openDocument(items[targetIndex], { historyIndex: targetIndex });
  }, [openDocument]);

  const goForward = useCallback(() => {
    const { items, index } = historyRef.current;
    if (index < 0 || index >= items.length - 1) {
      return;
    }
    const targetIndex = index + 1;
    openDocument(items[targetIndex], { historyIndex: targetIndex });
  }, [openDocument]);

  const jumpToHeading = useCallback((id) => {
    if (!id) {
      return;
    }
    dispatch({ type: "outline/activeChanged", id });
    dispatch({
      type: "scroll/requested",
      id,
      nonce: ++scrollNonceRef.current,
    });
  }, []);

  const setActiveHeadingId = useCallback((id) => {
    dispatch({ type: "outline/activeChanged", id });
  }, []);

  const requestExternalLink = useCallback((url) => {
    if (!url) {
      return;
    }
    dispatch({ type: "link/confirmRequested", url });
  }, []);

  const cancelExternalLink = useCallback(() => {
    dispatch({ type: "link/confirmCleared" });
  }, []);

  const confirmExternalLink = useCallback(async () => {
    const url = state.pendingExternalUrl;
    dispatch({ type: "link/confirmCleared" });
    if (!url) {
      return;
    }
    try {
      await backend.openExternalUrl(url);
    } catch (error) {
      dispatch({ type: "error/set", error: toErrorInfo(error) });
    }
  }, [state.pendingExternalUrl]);

  const zoomIn = useCallback(() => {
    updateSettings({ zoom: Math.min(200, settingsRef.current.zoom + 10) });
  }, [updateSettings]);

  const zoomOut = useCallback(() => {
    updateSettings({ zoom: Math.max(50, settingsRef.current.zoom - 10) });
  }, [updateSettings]);

  const resetZoom = useCallback(() => {
    updateSettings({ zoom: 100 });
  }, [updateSettings]);

  const cycleTheme = useCallback(() => {
    const index = THEMES.findIndex((t) => t.id === settingsRef.current.theme);
    const next = THEMES[(index + 1) % THEMES.length];
    updateSettings({ theme: next.id });
  }, [updateSettings]);

  const toggleFullscreen = useCallback(() => {
    backend.toggleFullscreen().catch((error) => {
      dispatch({ type: "error/set", error: toErrorInfo(error) });
    });
  }, []);

  const loadFolder = useCallback(async (path) => {
    const key = pathKey(path);
    if (inFlightLists.current.has(key)) {
      return;
    }
    inFlightLists.current.add(key);
    try {
      const entries = await backend.listDir(path);
      dispatch({ type: "folder/listLoaded", path, entries });
    } catch (error) {
      dispatch({ type: "folder/listFailed", path, error: toErrorInfo(error) });
    } finally {
      inFlightLists.current.delete(key);
    }
  }, []);

  // Load recent files and settings at startup.
  useEffect(() => {
    refreshRecents();
    let cancelled = false;
    (async () => {
      try {
        const loaded = await backend.getSettings();
        if (!cancelled) {
          dispatch({ type: "settings/loaded", settings: loaded });
        }
      } catch (error) {
        if (!cancelled) {
          dispatch({ type: "settings/loaded", settings: {} });
          dispatch({ type: "error/set", error: toErrorInfo(error) });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshRecents]);

  // Open the most recent file on startup when enabled in settings.
  useEffect(() => {
    if (
      didAutoOpenRef.current ||
      !state.settingsLoaded ||
      !state.recentsLoaded ||
      state.document !== null ||
      state.loadingDocument
    ) {
      return;
    }
    didAutoOpenRef.current = true;
    if (state.settings.openLastFile && state.recents.length > 0) {
      openDocument(state.recents[0].path);
    }
  }, [
    state.settingsLoaded,
    state.recentsLoaded,
    state.document,
    state.loadingDocument,
    state.settings.openLastFile,
    state.recents,
    openDocument,
  ]);

  // Keep refs in sync and apply theme/typography CSS variables when settings change.
  useEffect(() => {
    settingsRef.current = state.settings;
    applySettingsToDocument(state.settings);
  }, [state.settings]);

  useEffect(() => {
    currentDocPathRef.current = state.document?.path ?? "";
  }, [state.document?.path]);

  useEffect(() => {
    historyRef.current = { items: state.history, index: state.historyIndex };
  }, [state.history, state.historyIndex]);

  // Watch the active document's parent folder when autoRefresh is enabled.
  useEffect(() => {
    const docPath = state.document?.path;
    if (!docPath || !state.settings.autoRefresh) {
      backend.unwatchFile().catch(() => {});
      return undefined;
    }

    let cancelled = false;
    backend.watchFile(docPath).catch((error) => {
      if (!cancelled) {
        dispatch({ type: "error/set", error: toErrorInfo(error) });
      }
    });

    return () => {
      cancelled = true;
      backend.unwatchFile().catch(() => {});
    };
  }, [state.document?.path, state.settings.autoRefresh]);

  // React to live-refresh events from Go without clearing the visible document.
  useEffect(() => {
    return backend.onFileChanged(async (payload) => {
      if (!payload || !payload.path) {
        return;
      }
      const activePath = currentDocPathRef.current;
      if (!activePath || !isSamePath(activePath, payload.path)) {
        return;
      }
      if (payload.kind === "removed") {
        dispatch({ type: "document/removed", path: payload.path });
        return;
      }
      if (payload.kind === "modified") {
        try {
          const refreshed = await backend.readDocument(activePath);
          if (!isSamePath(currentDocPathRef.current, refreshed.path)) {
            return;
          }
          dispatch({ type: "document/refreshed", document: refreshed });
        } catch (error) {
          const info = toErrorInfo(error);
          if (info.code === "NOT_FOUND" || info.code === "DENIED") {
            dispatch({ type: "document/removed", path: activePath });
            return;
          }
          dispatch({ type: "error/set", error: info });
        }
      }
    });
  }, []);

  // Fetch any expanded folder that has no listing yet.
  useEffect(() => {
    for (const [key, path] of Object.entries(state.expanded)) {
      if (path && !state.listings[key]) {
        loadFolder(path);
      }
    }
  }, [state.expanded, state.listings, loadFolder]);

  // Drops are accepted in Go; the event only tells the UI which file to read.
  useEffect(() => {
    return backend.onFileOpened((payload) => {
      if (!payload) {
        return;
      }
      if (payload.error) {
        dispatch({ type: "error/set", error: toErrorInfo(payload.error) });
        return;
      }
      if (payload.path) {
        openDocument(payload.path);
      }
    });
  }, [openDocument]);

  const canGoBack = state.historyIndex > 0;
  const canGoForward =
    state.historyIndex >= 0 && state.historyIndex < state.history.length - 1;

  const value = {
    ...state,
    rendered,
    canGoBack,
    canGoForward,
    pickFile,
    pickFolder,
    openDocument,
    toggleFolder,
    retryFolder,
    dismissError,
    showError,
    updateSettings,
    resetSettings,
    toggleSettings,
    toggleSearch,
    setSearchQuery,
    goBack,
    goForward,
    jumpToHeading,
    setActiveHeadingId,
    requestExternalLink,
    cancelExternalLink,
    confirmExternalLink,
    zoomIn,
    zoomOut,
    resetZoom,
    cycleTheme,
    toggleFullscreen,
  };

  return (
    <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>
  );
}

/**
 * Returns the application state and actions.
 */
export function useAppState() {
  const value = useContext(AppStateContext);
  if (!value) {
    throw new Error("useAppState must be used inside AppStateProvider");
  }
  return value;
}
