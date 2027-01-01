import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useReducer,
  useRef,
} from "react";
import * as backend from "../services/backend.js";
import {
  appReducer,
  createInitialState,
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
  const inFlightLists = useRef(new Set());
  const settingsRef = useRef(state.settings);
  const didAutoOpenRef = useRef(false);

  const refreshRecents = useCallback(async () => {
    try {
      const recents = await backend.recentFiles();
      dispatch({ type: "recents/loaded", recents });
    } catch (error) {
      dispatch({ type: "recents/failed", error: toErrorInfo(error) });
    }
  }, []);

  const openDocument = useCallback(
    async (rawPath) => {
      const path = typeof rawPath === "string" ? rawPath : "";
      if (!path) {
        return;
      }
      const requestId = ++openRequestRef.current;
      dispatch({ type: "document/openStarted", requestId });
      try {
        const document = await backend.readDocument(path);
        dispatch({ type: "document/opened", requestId, document });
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

  // Keep ref in sync and apply theme/typography CSS variables when settings change.
  useEffect(() => {
    settingsRef.current = state.settings;
    applySettingsToDocument(state.settings);
  }, [state.settings]);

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

  const value = {
    ...state,
    pickFile,
    pickFolder,
    openDocument,
    toggleFolder,
    retryFolder,
    dismissError,
    updateSettings,
    resetSettings,
    toggleSettings,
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
