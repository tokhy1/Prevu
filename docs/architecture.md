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

## Current state (Phase 1)

- `main.go` creates the Wails application with the embedded `frontend/dist` assets and
  opens one window titled "Prevu" with the native title bar. No services are registered yet.
- `frontend/` renders the empty app shell: `Toolbar`, `Sidebar`, `Viewer`, `Outline` and
  `StatusBar`. Every colour comes from `frontend/src/themes/themes.css`.
- `build/config.yml` holds the product metadata (`com.prevu.desktop`, version `0.1.0`).
  `wails3 task common:update:build-assets` regenerates the packaging files under `build/`.
- `Taskfile.yml` and `build/*/Taskfile.yml` use pnpm and build only the three desktop targets.

## Planned backend (added with each phase)

| Piece | Where | Phase |
|---|---|---|
| Document service: `PickFile`, `PickFolder`, `ReadDocument`, `ListDir` | `internal/documents/service.go` | 2 |
| Access check: canonical real paths inside allowed folders, persisted allow-list | `internal/documents/access.go` | 2 |
| Local image handler (image types only, `nosniff`, sandbox CSP) | `internal/documents/` | 3 |
| Settings service: `GetSettings`, `SaveSettings`, `ResetSettings` | `internal/settings/service.go` | 4 |
| Watcher: one document at a time, watches the parent folder, ~200 ms debounce | `internal/documents/watcher.go` | 5 |
| Stable error codes: `NOT_FOUND`, `DENIED`, `NOT_UTF8`, `TOO_LARGE`, `IO` | `internal/documents/errors.go` | 2 |

Events: `file-changed` (`{ path, kind: "modified" | "removed" }`) and `file-opened`
(a file was dropped on the window).

## Frontend layers

- `src/components/` — React function components, one CSS Module each.
- `src/markdown/` — Markdown pipeline without React: markdown-it → DOMPurify → enhance
  (Shiki, KaTeX, Mermaid loaded lazily, only when present).
- `src/themes/` — `themes.css` (all colours, `--app-*` and `--md-*` variables) and
  `registry.js` (theme list + matching Shiki theme).
- `src/state/` and `src/hooks/` — React context + `useReducer`, shortcuts, search, scroll.
- `src/services/backend.js` — the only file that imports `@wailsio/runtime` or `bindings/`.

## Safety rules

- Markdown is untrusted input. Sanitize before inserting HTML; no scripts, iframes, forms or
  embedded objects.
- Go opens dialogs and receives drops; the UI can never grant itself access to a path.
- Every path-taking method resolves the real path (including symlinks) and checks it is
  inside an allowed folder.
- User files are never served as HTML or JavaScript. Local images use one Go handler that
  serves image types only with `nosniff` and a sandbox CSP header.
- Remote images are blocked by default. External links ask first and open in the browser,
  only for `http`, `https` and `mailto`.
- Mermaid runs in `strict` mode, KaTeX with `trust: false`.
- No telemetry, no CDN assets, no own HTTP server. The app works offline.

## Toolchain versions

The Wails CLI, Go module (`github.com/wailsapp/wails/v3`) and `@wailsio/runtime` must stay
on the same version: **v3.1.0**.
