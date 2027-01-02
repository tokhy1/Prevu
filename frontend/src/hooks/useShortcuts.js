import { useEffect } from "react";
import { useAppState } from "../state/AppState";

export function isMacPlatform() {
  if (typeof navigator === "undefined") {
    return false;
  }
  return /Mac|iPod|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
}

/**
 * Returns the user-facing shortcut reference list for the current OS.
 * @returns {readonly { label: string, keys: string[] }[]}
 */
export function getShortcutList() {
  const mod = isMacPlatform() ? "Cmd" : "Ctrl";
  const fullscreenKeys = isMacPlatform() ? ["Ctrl", "Cmd", "F"] : ["F11"];
  return [
    { label: "Open file", keys: [mod, "O"] },
    { label: "Open folder", keys: [mod, "Shift", "O"] },
    { label: "Find in document", keys: [mod, "F"] },
    { label: "Next / previous match", keys: ["Enter / Shift+Enter"] },
    { label: "Toggle sidebar", keys: [mod, "B"] },
    { label: "Cycle theme", keys: [mod, "Shift", "T"] },
    { label: "Open settings", keys: [mod, ","] },
    { label: "Zoom in / out / reset", keys: [mod, "+ / - / 0"] },
    { label: "Toggle fullscreen", keys: fullscreenKeys },
    { label: "Close search or dialog", keys: ["Esc"] },
  ];
}

/**
 * Global keyboard shortcuts matching PLAN.md:
 * - Ctrl/Cmd+O: Open file
 * - Ctrl/Cmd+Shift+O: Open folder
 * - Ctrl/Cmd+F: Search
 * - Ctrl/Cmd+B: Toggle sidebar
 * - Ctrl/Cmd+Shift+T: Cycle theme
 * - Ctrl/Cmd+,: Toggle settings
 * - Ctrl/Cmd+Plus / Minus / 0: Zoom in / out / reset
 * - F11 (or Ctrl+Cmd+F on macOS): Toggle fullscreen
 * - Esc: Close active dialog or search bar
 */
export function useShortcuts() {
  const {
    settings,
    settingsOpen,
    themeStudioOpen,
    searchOpen,
    pendingExternalUrl,
    pickFile,
    pickFolder,
    toggleSearch,
    updateSettings,
    toggleSettings,
    toggleThemeStudio,
    cancelExternalLink,
    zoomIn,
    zoomOut,
    resetZoom,
    cycleTheme,
    toggleFullscreen,
  } = useAppState();

  useEffect(() => {
    const onKeyDown = (event) => {
      const mac = isMacPlatform();
      const mod = mac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.altKey;

      if (event.key === "Escape") {
        if (pendingExternalUrl) {
          event.preventDefault();
          cancelExternalLink();
          return;
        }
        if (themeStudioOpen) {
          event.preventDefault();
          toggleThemeStudio(false);
          return;
        }
        if (settingsOpen) {
          event.preventDefault();
          toggleSettings(false);
          return;
        }
        if (searchOpen) {
          event.preventDefault();
          toggleSearch(false);
          return;
        }
      }

      const isMacFullscreen =
        mac &&
        event.ctrlKey &&
        event.metaKey &&
        !event.altKey &&
        !event.shiftKey &&
        event.key.toLowerCase() === "f";
      const isStandardFullscreen =
        !mac &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        event.key === "F11";

      if (isMacFullscreen || isStandardFullscreen) {
        event.preventDefault();
        toggleFullscreen();
        return;
      }

      if (!mod) {
        return;
      }

      const key = event.key.toLowerCase();
      if (key === "o" && event.shiftKey) {
        event.preventDefault();
        pickFolder();
      } else if (key === "o" && !event.shiftKey) {
        event.preventDefault();
        pickFile();
      } else if (key === "f" && !event.shiftKey) {
        event.preventDefault();
        toggleSearch(true);
      } else if (key === "b" && !event.shiftKey) {
        event.preventDefault();
        updateSettings({ sidebarOpen: !settings.sidebarOpen });
      } else if (key === "t" && event.shiftKey) {
        event.preventDefault();
        cycleTheme();
      } else if (key === "," && !event.shiftKey) {
        event.preventDefault();
        toggleSettings();
      } else if (event.key === "+" || event.key === "=") {
        event.preventDefault();
        zoomIn();
      } else if (event.key === "-" || event.key === "_") {
        event.preventDefault();
        zoomOut();
      } else if (event.key === "0") {
        event.preventDefault();
        resetZoom();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [
    settings.sidebarOpen,
    settingsOpen,
    themeStudioOpen,
    searchOpen,
    pendingExternalUrl,
    pickFile,
    pickFolder,
    toggleSearch,
    updateSettings,
    toggleSettings,
    toggleThemeStudio,
    cancelExternalLink,
    zoomIn,
    zoomOut,
    resetZoom,
    cycleTheme,
    toggleFullscreen,
  ]);
}
