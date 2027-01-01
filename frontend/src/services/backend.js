import { Browser, Events, Window } from "@wailsio/runtime";
import {
  FileChanged as FileChangedEvent,
  FileOpened as FileOpenedEvent,
} from "../../bindings/events/index.js";
import { Service as DocumentsService } from "../../bindings/prevu/internal/documents/index.js";
import { Service as SettingsService } from "../../bindings/prevu/internal/settings/index.js";

/**
 * Stable error codes returned by the Go document service.
 * @readonly
 */
export const ERROR_CODES = Object.freeze({
  NOT_FOUND: "NOT_FOUND",
  DENIED: "DENIED",
  NOT_UTF8: "NOT_UTF8",
  TOO_LARGE: "TOO_LARGE",
  IO: "IO",
});

const KNOWN_CODES = new Set(Object.values(ERROR_CODES));
const FALLBACK_MESSAGE = "Something went wrong.";

/**
 * An error from the Go backend with a stable code and a user-facing message.
 */
export class BackendError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   */
  constructor(code, message) {
    super(message);
    this.name = "BackendError";
    this.code = code;
  }
}

/**
 * @typedef {Object} DocumentData
 * @property {string} path
 * @property {string} name
 * @property {string} folder
 * @property {string} folderName
 * @property {string} content
 * @property {string} modified
 * @property {number} size
 */

/**
 * @typedef {Object} DirEntry
 * @property {string} name
 * @property {string} path
 * @property {boolean} isDir
 */

/**
 * @typedef {Object} RecentFile
 * @property {string} path
 * @property {string} name
 * @property {string} folder
 */

/**
 * @typedef {Object} FileOpenedPayload
 * @property {string} [path]
 * @property {{ code: string, message: string }} [error]
 */

/**
 * @typedef {Object} FileChangedPayload
 * @property {string} path
 * @property {"modified" | "removed"} kind
 */

/**
 * @typedef {Object} AppSettings
 * @property {number} version
 * @property {string} theme
 * @property {string} font
 * @property {number} fontSize
 * @property {number} lineHeight
 * @property {string} docWidth
 * @property {string} codeTheme
 * @property {boolean} lineNumbers
 * @property {boolean} lineWrap
 * @property {boolean} sidebarOpen
 * @property {boolean} outlineOpen
 * @property {boolean} autoRefresh
 * @property {boolean} restoreScroll
 * @property {boolean} openLastFile
 * @property {number} zoom
 */

function asString(value) {
  return typeof value === "string" ? value : "";
}

// Wails generates Document.modified as a string or as a Date depending on the
// binding options; the frontend always works with an ISO string.
function asDateTimeString(value) {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? "" : value.toISOString();
  }
  return asString(value);
}

function normaliseCode(code) {
  return typeof code === "string" && KNOWN_CODES.has(code) ? code : ERROR_CODES.IO;
}

function parseCause(cause) {
  if (typeof cause === "string") {
    try {
      const parsed = JSON.parse(cause);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  }
  return cause && typeof cause === "object" ? cause : null;
}

function toBackendError(error) {
  const cause = parseCause(error?.cause);
  const code = normaliseCode(cause?.code);
  const causeMessage = asString(cause?.message).trim();
  const errorMessage = asString(error?.message).trim();
  const message =
    causeMessage || errorMessage || FALLBACK_MESSAGE;
  return new BackendError(code, message);
}

async function call(run, map) {
  let value;
  try {
    value = await run();
  } catch (error) {
    throw toBackendError(error);
  }
  return map(value);
}

function toDocument(raw) {
  const value = raw ?? {};
  return {
    path: asString(value.path),
    name: asString(value.name),
    folder: asString(value.folder),
    folderName: asString(value.folderName),
    content: asString(value.content),
    modified: asDateTimeString(value.modified),
    size: typeof value.size === "number" && Number.isFinite(value.size) ? value.size : 0,
  };
}

function toEntry(raw) {
  const value = raw ?? {};
  return {
    name: asString(value.name),
    path: asString(value.path),
    isDir: Boolean(value.isDir),
  };
}

function toRecent(raw) {
  const value = raw ?? {};
  return {
    path: asString(value.path),
    name: asString(value.name),
    folder: asString(value.folder),
  };
}

function toSettings(raw) {
  const value = raw ?? {};
  return {
    version: typeof value.version === "number" ? value.version : 1,
    theme: asString(value.theme) || "system",
    font: asString(value.font) || "sans",
    fontSize: typeof value.fontSize === "number" && Number.isFinite(value.fontSize) ? value.fontSize : 15,
    lineHeight: typeof value.lineHeight === "number" && Number.isFinite(value.lineHeight) ? value.lineHeight : 1.7,
    docWidth: asString(value.docWidth) || "medium",
    codeTheme: asString(value.codeTheme) || "auto",
    lineNumbers: Boolean(value.lineNumbers),
    lineWrap: Boolean(value.lineWrap),
    sidebarOpen: value.sidebarOpen !== false,
    outlineOpen: value.outlineOpen !== false,
    autoRefresh: value.autoRefresh !== false,
    restoreScroll: value.restoreScroll !== false,
    openLastFile: Boolean(value.openLastFile),
    zoom: typeof value.zoom === "number" && Number.isFinite(value.zoom) ? value.zoom : 100,
  };
}

/**
 * Shows the native file dialog. Resolves to the canonical path of the chosen
 * Markdown file, or an empty string when the dialog is cancelled.
 * @returns {Promise<string>}
 */
export function pickFile() {
  return call(
    () => DocumentsService.PickFile(),
    (value) => asString(value),
  );
}

/**
 * Shows the native folder dialog. Resolves to the canonical path of the
 * chosen folder, or an empty string when the dialog is cancelled.
 * @returns {Promise<string>}
 */
export function pickFolder() {
  return call(
    () => DocumentsService.PickFolder(),
    (value) => asString(value),
  );
}

/**
 * Reads a Markdown file inside an allowed folder.
 * @param {string} path
 * @returns {Promise<DocumentData>}
 */
export function readDocument(path) {
  return call(
    () => DocumentsService.ReadDocument(asString(path)),
    (value) => toDocument(value),
  );
}

/**
 * Lists one level of an allowed folder: folders and Markdown files only.
 * @param {string} path
 * @returns {Promise<DirEntry[]>}
 */
export function listDir(path) {
  return call(
    () => DocumentsService.ListDir(asString(path)),
    (value) => (Array.isArray(value) ? value.map(toEntry) : []),
  );
}

/**
 * Returns recent files that still exist and are still allowed.
 * @returns {Promise<RecentFile[]>}
 */
export function recentFiles() {
  return call(
    () => DocumentsService.RecentFiles(),
    (value) => (Array.isArray(value) ? value.map(toRecent) : []),
  );
}

/**
 * Starts watching path (and its parent folder) for live refresh.
 * @param {string} path
 * @returns {Promise<void>}
 */
export function watchFile(path) {
  return call(
    () => DocumentsService.Watch(asString(path)),
    () => undefined,
  );
}

/**
 * Stops watching the currently watched document.
 * @returns {Promise<void>}
 */
export function unwatchFile() {
  return call(
    () => DocumentsService.Unwatch(),
    () => undefined,
  );
}

/**
 * Opens an external http, https, or mailto link in the OS default browser.
 * Callers must ask the user for confirmation before invoking this.
 * @param {string} rawUrl
 * @returns {Promise<void>}
 */
export function openExternalUrl(rawUrl) {
  const url = asString(rawUrl).trim();
  const match = url.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):/);
  const scheme = match ? match[1].toLowerCase() : "";
  if (scheme !== "http" && scheme !== "https" && scheme !== "mailto") {
    return Promise.reject(
      new BackendError(
        ERROR_CODES.DENIED,
        "Only http, https, and mailto links can be opened.",
      ),
    );
  }
  return call(
    () => Browser.OpenURL(url),
    () => undefined,
  );
}

/**
 * Toggles native fullscreen mode on the current window.
 * @returns {Promise<void>}
 */
export function toggleFullscreen() {
  return call(
    () => Window.ToggleFullscreen(),
    () => undefined,
  );
}

/**
 * Loads saved user preferences from Go.
 * @returns {Promise<AppSettings>}
 */
export function getSettings() {
  return call(
    () => SettingsService.GetSettings(),
    (value) => toSettings(value),
  );
}

/**
 * Saves user preferences in Go and returns the normalized stored settings.
 * @param {AppSettings} settings
 * @returns {Promise<AppSettings>}
 */
export function saveSettings(settings) {
  return call(
    () => SettingsService.SaveSettings(settings),
    (value) => toSettings(value),
  );
}

/**
 * Resets preferences to defaults in Go and returns them.
 * @returns {Promise<AppSettings>}
 */
export function resetSettings() {
  return call(
    () => SettingsService.ResetSettings(),
    (value) => toSettings(value),
  );
}

/**
 * Subscribes to files dropped on the window. Go grants access and emits the
 * event; the WebView only listens.
 * @param {(payload: FileOpenedPayload) => void} handler
 * @returns {() => void} unsubscribe function
 */
export function onFileOpened(handler) {
  if (typeof handler !== "function") {
    return () => {};
  }
  return Events.On(FileOpenedEvent, (event) => {
    const data = event?.data ?? {};
    if (data.error) {
      handler({
        error: {
          code: normaliseCode(data.error.code),
          message: asString(data.error.message) || FALLBACK_MESSAGE,
        },
      });
      return;
    }
    const path = asString(data.path);
    if (path) {
      handler({ path });
    }
  });
}

/**
 * Subscribes to live-refresh change events for the currently watched file.
 * @param {(payload: FileChangedPayload) => void} handler
 * @returns {() => void} unsubscribe function
 */
export function onFileChanged(handler) {
  if (typeof handler !== "function") {
    return () => {};
  }
  return Events.On(FileChangedEvent, (event) => {
    const data = event?.data ?? {};
    const path = asString(data.path);
    const kind = data.kind === "removed" ? "removed" : data.kind === "modified" ? "modified" : "";
    if (path && kind) {
      handler({ path, kind });
    }
  });
}
