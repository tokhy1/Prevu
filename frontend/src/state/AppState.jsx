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

const AppStateContext = createContext(null);

/**
 * Holds the application state and the async actions that talk to the Go
 * backend. Folder listings are fetched lazily, only when a folder is expanded.
 */
export function AppStateProvider({ children }) {
  const [state, dispatch] = useReducer(appReducer, undefined, createInitialState);
  const openRequestRef = useRef(0);
  const inFlightLists = useRef(new Set());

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

  // Load recent files once at startup.
  useEffect(() => {
    refreshRecents();
  }, [refreshRecents]);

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
