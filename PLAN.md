# Prevu: Project Plan (Go + Wails)

Prevu is a small, fast, **read-only** Markdown previewer for Windows, macOS and Linux.
It opens files, shows them beautifully and refreshes when they change. It never edits them.

This plan replaces the earlier Rust + Tauri plan.

## 1. Rules that keep it simple

1. Read-only. No editor in version 1.
2. No database, no own HTTP server, no Electron.
3. No state library. React context and `useReducer` are enough.
4. Create a file or folder only when there is real code for it.
5. Load Shiki, KaTeX and Mermaid only when a document needs them.

## 2. Tools

| Part | Choice |
|---|---|
| Desktop framework | Wails v3 (`v3.1.0`, pinned) |
| Backend | Go 1.26 or later |
| Frontend | React, Vite, JavaScript, CSS Modules, pnpm |
| Icons | lucide-react |
| Markdown | markdown-it + plugins |
| Safety | DOMPurify |
| Code / math / diagrams | Shiki, KaTeX, Mermaid |
| File watching | `fsnotify` |
| Settings | One JSON file in the user's config folder |
| Dialogs, clipboard, links, drag and drop | Built into Wails |
| Tests | Vitest, React Testing Library, `go test` |

Use the same version for the Wails CLI, the Go module and `@wailsio/runtime`. Commit `go.sum` and `pnpm-lock.yaml`.

## 3. Setup

### Windows (no MSVC, no Windows C++ SDK)

```powershell
winget install GoLang.Go OpenJS.NodeJS.LTS
# open a new terminal
npm install -g pnpm
go install github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0
wails3 doctor
```

WebView2 is already part of up-to-date Windows 10 and 11. NSIS is needed only to make the installer locally; GitHub Actions can do that for you.

Do not add Go packages that need CGO, or Windows will need a C compiler again.

### macOS

`xcode-select --install`, then Go, Node LTS, pnpm and the Wails CLI.

### Linux (Ubuntu 24.04+ or Debian 13+)

```bash
sudo apt install build-essential pkg-config libgtk-4-dev libwebkitgtk-6.0-dev
```

Then Go, Node LTS, pnpm and the Wails CLI. Older systems such as Ubuntu 22.04 and Debian 12 are **not supported**.

## 4. System design

```mermaid
flowchart LR
  subgraph UI["React (WebView)"]
    V[Viewer, Sidebar, Outline]
    P[Markdown pipeline]
  end
  subgraph Core["Go (Wails services)"]
    S[DocumentService] --> A[Access check]
    W[Watcher]
    C[SettingsService]
  end
  UI -- generated bindings --> Core
  W -- "file-changed event" --> UI
  A --> D[(Your files)]
  W --> D
```

**Go** does everything that touches the disk. **React** does everything you see.

### Methods and events

| Name | Purpose |
|---|---|
| `PickFile()`, `PickFolder()` | Native dialog, then allow that location |
| `ReadDocument(path)` | Returns `{ path, content, modified, size }` |
| `ListDir(path)` | One level only (lazy) |
| `Watch(path)`, `Unwatch()` | Only one watched document at a time |
| `GetSettings()`, `SaveSettings(s)`, `ResetSettings()` | Preferences and recent files |
| `file-changed` (event) | `{ path, kind: "modified" or "removed" }` |
| `file-opened` (event) | A file was dropped on the window |

Errors use stable codes: `NOT_FOUND`, `DENIED`, `NOT_UTF8`, `TOO_LARGE`, `IO`.

### Markdown pipeline

```mermaid
flowchart LR
  A[Text] --> B[markdown-it] --> C[DOMPurify] --> D[Show HTML] --> E[Enhance: code, math, diagrams, images, links]
```

A broken diagram or formula shows a small error box, and the rest still renders.

### Safety

A Markdown file is untrusted input, and page content can reach the Go methods.

- Always sanitize. No scripts, iframes, forms or embedded objects.
- Go opens the dialogs and receives drops, so the UI cannot grant itself access to a path.
- Every read resolves the real path (including symlinks) and checks it is inside an allowed folder.
- Local images go through one Go handler that serves image types only, with `nosniff` and a sandbox CSP header. Never serve user files as HTML or JavaScript.
- Remote images are blocked by default.
- External links ask first, then open in the browser. Allow only `http`, `https` and `mailto`.
- Mermaid runs in `strict` mode, KaTeX with `trust: false`. Set a strict Content Security Policy.

### Live refresh

Watch the **parent folder**, because many editors save by replacing the file. Filter by name, wait about 200 ms, read again and keep the scroll position. If the file is gone, keep the last content and show "File removed".

### Search and themes

Search uses the CSS Custom Highlight API, with `<mark>` wrapping where it is missing.

One theme is one block of CSS variables: `--app-*` for the interface, `--md-*` for the document. Themes: System, GitHub Light, GitHub Dark, Nord, Dracula, Tokyo Night, Solarized Light, Sepia.

Settings: theme, font, font size, line height, width, code theme, line numbers, wrap, sidebar, outline, auto refresh, restore scroll, open last file, zoom.

## 5. Folder structure

```
prevu/
├─ .github/workflows/    ci.yml, release.yml
├─ main.go               app and window setup
├─ internal/
│  ├─ documents/         service.go, access.go, watcher.go, errors.go
│  └─ settings/          service.go
├─ frontend/
│  ├─ src/
│  │  ├─ components/     Toolbar, Sidebar, Viewer, Outline,
│  │  │                  SearchBar, StatusBar, Settings
│  │  ├─ markdown/       parser.js, sanitize.js, enhance/
│  │  ├─ themes/         registry.js, themes.css
│  │  ├─ state/  hooks/  styles/
│  │  └─ services/backend.js   the ONLY file that imports Wails
│  ├─ bindings/          generated, do not edit
│  └─ package.json
├─ build/                Wails packaging files, config.yml, icons
├─ Taskfile.yml          change it to use pnpm
├─ fixtures/  docs/
└─ PLAN.md  AGENTS.md  README.md
```

Start with `wails3 init` using a React template, then adapt it.

## 6. Screen layout

The native title bar, a toolbar under it, then three columns (folder and recent files, document, outline) and a status bar (file name, read-only, words, reading time, zoom).

## 7. Phases

Each phase needs your approval before it starts.

| # | Phase | Done when |
|---|---|---|
| 1 | Foundation, app shell, CI | Empty app opens; CI passes on 3 systems |
| 2 | Open, drag and drop, folder tree, recent files | Arabic and Unicode names work; blocked paths refused |
| 3 | Markdown and typography | Demo file looks right; unsafe HTML removed |
| 4 | Themes and settings | Instant switch; survives restart |
| 5 | Live refresh | Works with replace-style saves, delete and rename |
| 6 | Search, outline, back/forward, links, zoom, shortcuts | All shortcuts work |
| 7 | KaTeX, Mermaid, callouts, wikilinks | Lazy loaded; bad input does not break the page |
| 8 | Tests, speed, packaging, release | Installers on GitHub Releases |

For Arabic, put `dir="auto"` on text blocks and keep code left-to-right.

Shortcuts: `Ctrl` on Windows/Linux, `Cmd` on macOS. Open file `O`, folder `Shift+O`, search `F`, sidebar `B`, themes `Shift+T`, settings `,`, zoom `+ - 0`, fullscreen `F11`, close `Esc`.

## 8. Testing

- **JavaScript:** rendering, sanitizing, outline, path resolving, search, themes.
- **Go:** reading, listing, access check, settings, watcher start and stop.
- **Fixtures:** every Markdown feature, Arabic, empty, broken and very large files.
- **Manual before release:** open, drop, live refresh and links on all three systems.

## 9. Speed targets

Cold start under 1 s, warm under 500 ms, small file under 100 ms, theme switch under 100 ms, idle memory under 100 MB, installer under 15 MB. These are goals, not promises. AppImage will be much bigger. Record real numbers in `docs/performance.md`.

## 10. CI and releases

- `ci.yml`: lint and tests on Windows, macOS and Linux.
- `release.yml`: runs on a `v*` tag and makes a **draft** release with a Windows installer, macOS app zips (Apple Silicon and Intel) and Linux packages (x64 and Arm64).

Both work only after Phase 1 creates the project.

To release:

1. Set `info.version` in `build/config.yml`, then run `wails3 update build-assets`.
2. Commit and merge to `main`.
3. `git tag v0.1.0` and `git push origin v0.1.0`.
4. Test the draft release, then publish it.

Builds are not signed at first, so Windows and macOS will warn users.

## 11. Risks

| Risk | Plan |
|---|---|
| Wails v3 became stable recently (October 2026) | Pin the version; upgrade on purpose, not automatically |
| Linux needs GTK 4 and WebKitGTK 6.0 | State the minimum versions in the README |
| WebViews differ between systems | CI plus manual checks |
| Big documents freeze the UI | Size limit and warning; highlight only visible code |

## 12. Later, not now

Tabs, custom themes, command palette, PDF export, plugins, workspaces, global search, bookmarks, graph view, editing, code signing, auto-update.

## 13. Decide before Phase 1

The plan assumes the answer in brackets: license (MIT), identifier (`com.prevu.desktop`), open `.md` files by double-click (yes, Phase 8), Linux Arm64 (yes).
