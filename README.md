# Prevu

A small, fast, **read-only** Markdown previewer for Windows, macOS and Linux.
It opens files, shows them beautifully and refreshes when they change. It never edits them.

Built with **Go + Wails v3** on the backend and **React + Vite (JavaScript)** on the frontend.

> **Status: Phase 7 — KaTeX math, Mermaid diagrams, callouts, wikilinks, and shortcuts reference.**
> You can open Markdown files, browse allowed folders, reopen recent files, drop a file on
> the window, view formatted Markdown with lazy-loaded Shiki code highlighting, KaTeX math,
> Mermaid diagrams, callouts, and wikilinks, switch across 8 built-in themes, customize
> preferences (with an in-app Keyboard Shortcuts reference), refresh live on file edits,
> search inside documents, jump via the outline panel, and navigate Back/Forward safely.
> Final tests, performance measurements, and installers arrive in Phase 8 (see
> [PLAN.md](PLAN.md)).

## What works in Phase 7

- **Lazy KaTeX math & Mermaid diagrams:** Inline (`$...$`) and block (`$$...$$`) math renders
  with `katex` (`trust: false`), and ```` ```mermaid ```` blocks render with `mermaid`
  (`securityLevel: "strict"`). Both load only when a document contains them, and invalid
  expressions or diagrams show an isolated error box without breaking the rest of the page.
- **Callouts & wikilinks:** GitHub/Obsidian callouts (`NOTE`, `TIP`, `IMPORTANT`, `WARNING`,
  `CAUTION`) and `[[Page]]` / `[[Page|Alias]]` / `[[Page#Heading]]` wikilinks opened safely
  through Go's allow-list checks.
- **Shortcuts reference:** Settings includes a **Keyboard Shortcuts** reference section
  matching your platform (`Ctrl` / `Cmd`).
- **Search:** `Ctrl/Cmd+F` searches inside the document using the CSS Custom Highlight API
  with an automatic `<mark>` fallback, match counts, `Enter` / `Shift+Enter` navigation, and
  `Esc` to close.
- **Outline & stats:** Live clickable table of contents synced with scroll position, plus
  word count and estimated reading time in the status bar.
- **Navigation & safe links:** Toolbar Back/Forward history, relative `.md` link navigation
  inside allowed folders, and confirmation before opening external `http`/`https`/`mailto`
  links in your OS browser.
- **Zoom & keyboard shortcuts:** `Ctrl/Cmd` + `O` (open file), `Shift+O` (open folder),
  `F` (search), `B` (sidebar), `Shift+T` (cycle theme), `,` (settings), `+` / `-` / `0`
  (zoom), `F11` (`Ctrl+Cmd+F` on macOS) for fullscreen, and `Esc` to close dialogs/search.
- **Live refresh (`fsnotify`):** Watches the active document's parent folder (one document
  at a time, ~200 ms debounce) so both in-place saves and atomic replace-style editor saves
  refresh automatically while preserving your scroll position. If the file is deleted or
  renamed away, Prevu keeps the last loaded content visible and shows a `"File removed"`
  notice until the file returns.
- **Theme Studio (12 curated themes):** `All Themes`, `Favorites`, and 4 categories
  (`GEN Z & CREATIVE`: Acid Green, Cyberpunk, Y2K Chrome; `MODERN & MINIMAL`: Linear Dark,
  Vercel Mono, Soft Luxury; `FUTURISTIC & AI`: AI Future, Aurora, Glassmorphism;
  `COLORFUL & AESTHETIC`: Pastel Dream, Synthwave, Forest) with search, color previews,
  light/dark variants, live preview, Framer Motion transitions, and persistence in both
  `localStorage` and `Prevu/settings.json`.
- **Settings persistence:** Font (`sans`, `serif`, `mono`), font size, line height, document
  width, code theme, code line numbers, code line wrap, sidebar/outline visibility, auto
  refresh, restore scroll, open last file on startup, zoom, and **Reset to defaults** — saved
  atomically to `Prevu/settings.json` in your OS config folder.
- **Lazy Shiki syntax highlighting:** Code blocks highlight asynchronously with
  `@shikijs/core` + `@shikijs/engine-javascript` only when code blocks are present.
- **Markdown pipeline (`markdown-it` + `DOMPurify`):** Renders headings, lists, task lists,
  tables, footnotes, frontmatter properties, code blocks (`dir="ltr"`), and safe `<details>`
  blocks while removing `<script>`, `<iframe>`, `<form>`, `<style>`, and inline event handlers.
- **Local images:** Relative images inside allowed folders load safely through a Go handler
  (`image/*` only, `X-Content-Type-Options: nosniff`, sandbox CSP). Remote images are blocked
  by default.
- **Open file / Open folder / Drag and drop / Recent files:** Go handles dialogs, drops,
  canonical path access checks, symlink containment, UTF-8/BOM handling, 5 MiB size limit,
  and up to 10 recent files.

Prevu keeps two small state files in your OS config folder (`%AppData%\Prevu\` on Windows,
`~/Library/Application Support/Prevu/` on macOS, and `~/.config/Prevu/` on Linux):
`documents.json` (allowed folders and recent files) and `settings.json` (preferences). It
never writes document contents. Deleting them resets access, recents, and preferences.

`fixtures/` has sample files to try: `welcome.md`, `markdown-demo.md`, `مرحبا.md`, and `empty.md`.

## Requirements

- **Go 1.26 or later**
- **Node.js LTS** and **pnpm 10** (`npm install -g pnpm`)
- **Wails v3 CLI**, pinned to the same version as the Go module and `@wailsio/runtime`:

  ```bash
  go install github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0
  wails3 doctor
  ```

- **Windows:** WebView2 (already included in up-to-date Windows 10 and 11). No C compiler or
  Windows SDK is needed. NSIS is only required to build the installer locally.
- **macOS:** `xcode-select --install`.
- **Linux:** Ubuntu 24.04+ or Debian 13+ (older releases are not supported):

  ```bash
  sudo apt install build-essential pkg-config libgtk-4-dev libwebkitgtk-6.0-dev
  ```

## Development

```bash
wails3 dev                         # run the app with hot reload
wails3 generate bindings -clean=true
cd frontend && pnpm lint && pnpm test && pnpm build && cd ..
gofmt -l .                         # must print nothing
go vet ./...
go test ./...
wails3 build
```

`frontend/bindings/` is generated by Wails — do not edit it by hand.

## Project layout

```
.
├─ main.go                  app and window setup (wires everything together)
├─ internal/
│  ├─ documents/            document service, access check, image handler, watcher, state file, drop handling
│  └─ settings/             settings service and atomic JSON persistence
├─ frontend/                React + Vite frontend
│  ├─ src/components/       Toolbar, Sidebar, FolderTree, Viewer, Outline, SearchBar, StatusBar, Settings, ...
│  ├─ src/hooks/            useSearch, useShortcuts
│  ├─ src/markdown/         markdown-it + DOMPurify pipeline, metrics, and lazy Shiki enhancer (no React)
│  ├─ src/state/            appReducer, AppState, and settings helpers
│  ├─ src/themes/           theme tokens and registry (the only place colours live)
│  ├─ src/styles/           global reset and layout tokens
│  ├─ src/services/         backend.js — the only file that imports Wails
│  └─ bindings/             generated, do not edit
├─ fixtures/                welcome.md, markdown-demo.md, مرحبا.md, empty.md, sample-diagram.svg
├─ build/                   Wails packaging files, config.yml, icons
├─ Taskfile.yml             build tasks (pnpm)
├─ docs/                    architecture and other notes
├─ .github/workflows/       ci.yml, release.yml
└─ PLAN.md, AGENTS.md
```

## Checks

CI runs on Windows, macOS and Ubuntu 24.04: `wails3 generate bindings`, `pnpm lint`,
`pnpm test`, `pnpm build`, `gofmt -l .`, `go vet ./...` and `go test ./...`.
Releases are built from `v*` tags and published as a draft GitHub release.

## License

[MIT](LICENSE)
