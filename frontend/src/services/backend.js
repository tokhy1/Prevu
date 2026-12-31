import { Events } from "@wailsio/runtime";
import { FileOpened as FileOpenedEvent } from "../../bindings/events/index.js";
import { Service } from "../../bindings/prevu/internal/documents/index.js";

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

/**
 * Shows the native file dialog. Resolves to the canonical path of the chosen
 * Markdown file, or an empty string when the dialog is cancelled.
 * @returns {Promise<string>}
 */
export function pickFile() {
  return call(
    () => Service.PickFile(),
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
    () => Service.PickFolder(),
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
    () => Service.ReadDocument(asString(path)),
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
    () => Service.ListDir(asString(path)),
    (value) => (Array.isArray(value) ? value.map(toEntry) : []),
  );
}

/**
 * Returns recent files that still exist and are still allowed.
 * @returns {Promise<RecentFile[]>}
 */
export function recentFiles() {
  return call(
    () => Service.RecentFiles(),
    (value) => (Array.isArray(value) ? value.map(toRecent) : []),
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
