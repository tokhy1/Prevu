# Architecture

Prevu is a desktop app with two halves:

- **Go + Wails v3** does everything that touches the disk: dialogs, reading files,
  directory listing, watching, settings. It is the only side that can grant access to a path.
- **React (WebView)** does everything the user sees. It calls Go through generated
  bindings, wrapped by `frontend/src/services/backend.js`.

```
React (WebView)                       Go (Wails services)
  components, hooks, state   ──bindings──▶  DocumentService ──▶ access check ──▶ your files
  markdown pipeline                         Watcher (fsnotify)
                                            SettingsService ──▶ settings.json
  file-changed / file-opened  ◀─events────  Watcher / app
```

## Current state (Phase 7)

- `main.go` creates the Wails application with the embedded `frontend/dist` assets, wires the
  local image middleware (`documents.NewImageHandler`), opens one window titled "Prevu" sized
  to fit the primary screen work area (`1100×680` default) with `EnableFileDrop`, and registers
  both `internal/documents.Service` and `internal/settings.Service`. It also wires the native
  dialogs (`wailsPicker`), the `file-opened` and `file-changed` events, and the
  `WindowFilesDropped` listener.
- `internal/documents/` handles file access, dialogs, directory listing, local image serving,
  live-refresh watching, and `documents.json` state:
  - `access.go` — canonical paths (`filepath.Abs` + `filepath.EvalSymlinks`), the folder
    allow-list and containment checks with `filepath.Rel`.
  - `service.go` — the seven bound methods (`PickFile`, `PickFolder`, `ReadDocument`,
    `ListDir`, `RecentFiles`, `Watch`, `Unwatch`) plus `ServiceShutdown` to stop active
    watchers on app exit.
  - `watcher.go` — `fsnotify` watcher on the active file's parent folder (~200 ms debounce),
    handling in-place writes, atomic replace-style saves, deletes, and renames, emitting
    `file-changed` (`{ path, kind: "modified" | "removed" }`).
  - `images.go` — `NewImageHandler`, serving local images on `/_prevu/image` after running
    `Access.CheckFile`, extension/header checks, `nosniff`, and a sandbox CSP header.
  - `store.go` — `Prevu/documents.json` in the OS user config folder (atomic temp + rename,
    private permissions; missing or corrupt files are treated as empty state).
  - `errors.go` — typed errors with stable codes and JSON marshaling for Wails.
  - `drop.go` — `AcceptDrop`, called only from `main.go`, never bound to the WebView.
- `internal/settings/` persists preferences in `Prevu/settings.json` with three bound
  methods (`GetSettings`, `SaveSettings`, `ResetSettings`), schema normalization, and atomic
  writes.
- `frontend/src/services/backend.js` is the only file that imports `@wailsio/runtime` or
  `frontend/bindings/`. It normalizes Wails errors (`error.cause` is the JSON from
  `MarshalError`) into `BackendError { code, message }`, and wraps `Browser.OpenURL`
  (`http`, `https`, `mailto` only) and `Window.ToggleFullscreen`.
- `frontend/src/markdown/` renders Markdown without React (`frontmatter.js`, `paths.js`,
  `parser.js`, `sanitize.js`, `metrics.js`, `render.js`, `enhance/code.js`,
  `enhance/math.js`, `enhance/mermaid.js`), enforcing `dir="auto"` on text blocks,
  `dir="ltr"` on code and math/diagrams, remote image blocking, strict DOMPurify
  sanitization, callouts, wikilinks, heading/word-count extraction, and lazy-loaded Shiki,
  KaTeX (`trust: false`), and Mermaid (`strict` mode). See
  [markdown-support.md](markdown-support.md).
- `frontend/src/themes/` holds all colours and theme definitions (`themes.css`,
  `registry.js`) for all 8 themes. See [theme-system.md](theme-system.md).
- `frontend/src/state/` holds `appReducer.js`, `settings.js`, and `AppState.jsx`
  (context + `useReducer`, navigation history, search state, link confirmation, and async
  document/settings actions).
- `frontend/src/hooks/` holds `useSearch.js` (CSS Custom Highlight API with `<mark>`
  fallback) and `useShortcuts.js` (cross-platform `Ctrl`/`Cmd` shortcuts and `F11`).
- `frontend/src/components/` renders the toolbar (open actions, Back/Forward, search,
  sidebar/outline toggles, theme selector, settings button), error banner, lazy folder tree,
  recent files, sanitized Markdown viewer with floating search bar, interactive outline,
  external link confirmation modal, settings modal, and status bar (word count, reading
  time, zoom). Every colour comes from `frontend/src/themes/themes.css`.
- `build/config.yml` holds the product metadata (`com.prevu.desktop`, version `0.1.0`).
  `wails3 task common:update:build-assets` regenerates the packaging files under `build/`.

### Bound methods (`documents.Service`)

Only these seven exported methods are bound (`ServiceShutdown` is an internal Wails
lifecycle hook, and everything else in the package is unexported or takes the service as an
argument like `AcceptDrop` and `AttachFileChangedEmitter`).

| Method | Behaviour |
|---|---|
| `PickFile()` | Native dialog for one `.md` / `.markdown` file, allows its containing folder, returns its canonical path (empty string when cancelled). |
| `PickFolder()` | Native dialog for a folder, allows it and returns its canonical path (empty string when cancelled). |
| `ReadDocument(path)` | Access check, Markdown check, 5 MiB limit, UTF-8 check, strips a UTF-8 BOM, returns the document, records it in recents. |
| `ListDir(path)` | Access check, one level only, folders first then files (case-insensitive by name); skips hidden entries, non-Markdown files and symlinks escaping the allow-list. |
| `RecentFiles()` | Most recent first (max 10), drops files that no longer exist or are no longer allowed and saves the pruned list. |
| `Watch(path)` | Access check, Markdown check, replaces any previous watcher, watches the parent folder with a ~200 ms debounce. |
| `Unwatch()` | Stops the active watcher goroutine and timer, if any. |

`ListDir` entries carry `{ name, path, isDir }`. For symlinks that stay inside an allowed
folder, `path` is the resolved target. `ReadDocument` returns
`{ path, name, folder, folderName, content, modified, size }`.

### Errors

Stable codes: `NOT_FOUND`, `DENIED`, `NOT_UTF8`, `TOO_LARGE`, `IO`. `MarshalError` encodes
them as `{ "code": ..., "message": ... }`, which Wails delivers to the frontend as
`error.cause`. Messages are safe to show to the user.

### Allowing paths

1. A path becomes allowed only when the user picks a file/folder in a native dialog or drops
   a Markdown file on the window.
2. Picking or dropping a file allows its **containing folder**, so the tree can show siblings.
3. Every path-taking method resolves the real path (including symlinks) and checks it is
   inside an allowed folder. `..` traversal, sibling prefixes such as `/docs2` vs `/docs`
   and symlink escapes are rejected with `DENIED`.
4. A dropped folder or non-Markdown file is ignored and grants nothing. Only the first
   dropped Markdown file is opened.

### Drag and drop

Wails needs `EnableFileDrop` on the window and an element with `data-file-drop-target` in the
DOM (the app root). Wails adds the `file-drop-target-active` class while dragging over it.
The drop is delivered to Go as `WindowFilesDropped`; `main.go` calls `documents.AcceptDrop`
and emits `file-opened` with `{ path }` or `{ error: { code, message } }`. The frontend only
listens and then calls `ReadDocument(path)` like any other open. The frontend can never call
the drop handler.

### Lazy folder tree

The frontend keeps root folders, an `expanded` map and a per-folder listing cache. Expanding
a folder for the first time asks Go for `ListDir(path)`; collapsing and expanding again uses
the cache. If a folder fails to load, the error is shown inline with a **Retry** button.
Opening a file adds its folder as a root when no existing root already covers it, and expands
the folders leading to the file. Path comparisons in JavaScript normalize separators and are
case-insensitive for Windows-style paths; Go remains the authority for access checks.

### Viewer & live refresh

The viewer renders the document through `frontend/src/markdown/render.js` (`markdown-it`
plus `DOMPurify`), enhances code blocks lazily with Shiki, renders extracted frontmatter as
React text nodes, announces blocked remote images, preserves scroll position across live
refreshes (and across file switches when `restoreScroll` is enabled), keeps the last copy
visible with a `"File removed"` notice if the file disappears, and intercepts link clicks so
the WebView never navigates away from the app.

## Events

Events: `file-changed` (`{ path, kind: "modified" | "removed" }`) and `file-opened`
(a file was dropped on the window).

## Frontend layers

- `src/components/` — React function components, one CSS Module each.
- `src/state/` — `appReducer.js` (pure state and path helpers) and `AppState.jsx`
  (context + `useReducer` + async actions + `file-opened` subscription).
- `src/markdown/` — Markdown pipeline without React (Phase 3): markdown-it → DOMPurify →
  enhance (Shiki, KaTeX, Mermaid loaded lazily, only when present).
- `src/themes/` — `themes.css` (all colours, `--app-*` and `--md-*` variables) and
  `registry.js` (theme list + matching Shiki theme, Phase 4).
- `src/hooks/` — shortcuts, search and scroll helpers (later phases).
- `src/services/backend.js` — the only file that imports `@wailsio/runtime` or `bindings/`.

## Safety rules

- Markdown is untrusted input. Sanitize before inserting HTML; no scripts, iframes, forms or
  embedded objects.
- Go opens dialogs and receives drops; the UI can never grant itself access to a path.
- Every path-taking method resolves the real path (including symlinks) and checks it is
  inside an allowed folder.
- Prevu never writes to, renames or deletes the user's documents. The only file it writes is
  its own state file in the user config folder.
- User files are never served as HTML or JavaScript. Local images use one Go handler that
  serves image types only with `nosniff` and a sandbox CSP header.
- Remote images are blocked by default. External links ask first and open in the browser,
  only for `http`, `https` and `mailto`.
- Mermaid runs in `strict` mode, KaTeX with `trust: false`.
- No telemetry, no CDN assets, no own HTTP server. The app works offline.

## Toolchain versions

The Wails CLI, Go module (`github.com/wailsapp/wails/v3`) and `@wailsio/runtime` must stay
on the same version: **v3.1.0**.
