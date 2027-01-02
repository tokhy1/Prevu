# Prevu: Project Plan (Go + Wails)

Prevu is a small, fast, **read-only** Markdown previewer for Windows, macOS and Linux.
It opens files, shows them beautifully and refreshes when they change. It never edits them.

This plan replaces the earlier Rust + Tauri plan and reflects the current implementation through Phase 7, along with Phase 8 and future work.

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
| Frontend | React, Vite, JavaScript, CSS Modules, pnpm (`pnpm@10.19.0`) |
| Icons | `lucide-react` |
| Markdown | `markdown-it` + `markdown-it-footnote`, `markdown-it-task-lists`, plus internal rules (frontmatter, callouts, math, wikilinks) |
| Safety | `dompurify` |
| Code / math / diagrams | `@shikijs/core` + `@shikijs/engine-javascript` (`@shikijs/themes`, `@shikijs/langs`), `katex`, `mermaid` |
| File watching | `github.com/fsnotify/fsnotify` |
| State & settings | Atomic JSON files in the OS user config folder (`Prevu/documents.json`, `Prevu/settings.json`) |
| Dialogs, links, fullscreen, drag and drop | Built into Wails v3 (`Dialog`, `Browser`, `Window`, `WindowFilesDropped`) |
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
    V[Viewer, Sidebar, Outline, SearchBar, Settings]
    P[Markdown pipeline]
  end
  subgraph Core["Go (Wails services)"]
    S[DocumentService] --> A[Access check]
    I[ImageHandler /_prevu/image] --> A
    W[Watcher fsnotify]
    C[SettingsService]
  end
  UI -- generated bindings --> Core
  W -- "file-changed event" --> UI
  A --> D[(Your files)]
  W --> D
```

**Go** does everything that touches the disk. **React** does everything you see.

### Methods and events

| Name | Service / Kind | Purpose |
|---|---|---|
| `PickFile()`, `PickFolder()` | `documents.Service` | Native dialog, then allow that location |
| `ReadDocument(path)` | `documents.Service` | Access check, 5 MiB limit, UTF-8/BOM check; returns `{ path, name, folder, folderName, content, modified, size }` |
| `ListDir(path)` | `documents.Service` | Access check, one level only (lazy), folders first, hidden skipped |
| `RecentFiles()` | `documents.Service` | Returns up to 10 existing & allowed recent files, pruning stale ones |
| `Watch(path)`, `Unwatch()` | `documents.Service` | Only one watched document at a time (parent folder, ~200 ms debounce; stopped on `ServiceShutdown`) |
| `GetSettings()`, `SaveSettings(s)`, `ResetSettings()` | `settings.Service` | Normalized preferences persisted in `Prevu/settings.json` |
| `/_prevu/image?path=...` | Asset middleware | Serves allowed local images (`image/*` only, 25 MiB cap, `nosniff`, `default-src 'none'; sandbox`) |
| `file-changed` | Event (Go → UI) | `{ path, kind: "modified" \| "removed" }` |
| `file-opened` | Event (Go → UI) | A Markdown file was dropped on the window (`AcceptDrop`) |

Errors use stable codes: `NOT_FOUND`, `DENIED`, `NOT_UTF8`, `TOO_LARGE`, `IO`.

### Markdown pipeline

```mermaid
flowchart LR
  A[Text] --> B[extractFrontmatter + markdown-it] --> C[DOMPurify] --> D[Viewer HTML] --> E[Lazy Enhance: Shiki, KaTeX, Mermaid, Search]
```

A broken diagram or formula shows an isolated error box (`.prevu-enhance-error`), and the rest of the document still renders.

### Safety

A Markdown file is untrusted input, and page content can reach the Go methods.

- Always sanitize. No `<script>`, `<style>`, `<iframe>`, `<form>`, `<object>`, `<embed>`, or inline event handlers. Heading IDs are prefixed with `user-content-` to prevent DOM clobbering.
- Go opens the dialogs and receives drops (`AcceptDrop`), so the UI cannot grant itself access to a path.
- Every read resolves the real path (including symlinks) and checks it is inside an allowed folder.
- Local images go through one Go handler (`internal/documents/images.go`) that checks `Access.CheckFile`, image extensions, and sniffed file headers (`nosniff` + `Content-Security-Policy: default-src 'none'; sandbox`). Never serve user files as HTML or JavaScript.
- Remote images are blocked by default (`http://`, `https://`, `//`).
- External links ask for confirmation first (`LinkConfirmDialog`), then open in the OS browser via `Browser.OpenURL`. Only `http`, `https` and `mailto` are allowed.
- Mermaid runs in `strict` security mode, KaTeX with `trust: false` and offline bundled fonts.
- Production builds inject a strict Content Security Policy `<meta>` tag in `frontend/vite.config.js`.

### Live refresh

Watch the **parent folder**, because many editors save by replacing the file. Filter by name, wait ~200 ms, read again and keep the scroll position (including across async code/math/diagram enhancements). If the file is deleted or moved away, keep the last content visible and show `"File removed"`.

### Search, outline, navigation & window sizing

- **Window sizing:** Keep the **native title bar** on all systems. Default size is `1100 × 680` (`640 × 420` min), clamped and centered inside the active screen's `WorkArea` on `WindowShow` so Close / Minimize / Maximize stay visible even on `1366 × 768` or smaller screens.
- **Search:** Uses the CSS Custom Highlight API (`::highlight`), with `<mark data-search-match>` wrapping fallback where unsupported.
- **Outline & stats:** Extracts headings (`h1`–`h6`) with scroll-synced active heading highlighting, plus word count and reading time in the status bar.
- **Navigation:** Back/Forward document history in the toolbar, relative `.md`/`.markdown` links and `[[wikilinks]]` routed through Go's `ReadDocument` allow-list check.

### Themes, Theme Studio & settings

One theme is one block of CSS variables in `frontend/src/themes/themes.css`: `--app-*` for the interface, `--md-*` for the document (including callouts and search highlights), and `--studio-*` for the Theme Studio.

**Theme Studio** (`ThemeStudio.jsx`, animated with `framer-motion`, zero CDN assets) provides **12 themes across 4 categories** (`All Themes`, `Favorites`, search, color swatch previews, light/dark variant toggles, **Live Preview** with revert on `Esc`, and **Apply Theme**):

- **GEN Z & CREATIVE:** `Acid Green`, `Cyberpunk`, `Y2K Chrome`
- **MODERN & MINIMAL:** `Linear Dark` *(default)*, `Vercel Mono`, `Soft Luxury`
- **FUTURISTIC & AI:** `AI Future`, `Aurora`, `Glassmorphism`
- **COLORFUL & AESTHETIC:** `Pastel Dream`, `Synthwave`, `Forest`

Selected theme and variant persist in `localStorage` (`prevu.theme`, `prevu.themeVariant`) and sync with `Prevu/settings.json` via Go. Favorites persist in `localStorage` (`prevu.favoriteThemes`). Shiki code highlighting and Mermaid diagrams follow the active/previewed light or dark variant.

Settings (`Prevu/settings.json`): `theme`, `font`, `fontSize`, `lineHeight`, `docWidth`, `codeTheme`, `lineNumbers`, `lineWrap`, `sidebarOpen`, `outlineOpen`, `autoRefresh`, `restoreScroll`, `openLastFile`, `zoom`. Includes **Reset to defaults**, a shortcut to open **Theme Studio**, and an in-app **Keyboard Shortcuts** reference section.

## 5. Folder structure

```
prevu/
├─ .github/workflows/    ci.yml, release.yml
├─ main.go               app, window bounds, image middleware, drops, service wiring
├─ main_test.go          window work-area bounds tests
├─ internal/
│  ├─ documents/         service.go, access.go, watcher.go, images.go, store.go, drop.go, errors.go (+ *_test.go)
│  └─ settings/          service.go, service_test.go
├─ frontend/
│  ├─ src/
│  │  ├─ components/     Toolbar, Sidebar, FolderTree, Viewer, Outline, SearchBar,
│  │  │                  StatusBar, Settings, ThemeStudio, ErrorBanner, LinkConfirmDialog
│  │  ├─ markdown/       frontmatter.js, paths.js, parser.js, sanitize.js, metrics.js, render.js
│  │  │  └─ enhance/     code.js (Shiki), math.js (KaTeX), mermaid.js (Mermaid)
│  │  ├─ themes/         registry.js, themes.css
│  │  ├─ state/          appReducer.js, AppState.jsx, settings.js
│  │  ├─ hooks/          useSearch.js, useShortcuts.js
│  │  ├─ styles/         global.css
│  │  └─ services/       backend.js (the ONLY file importing @wailsio/runtime or bindings/)
│  ├─ bindings/          generated, do not edit
│  └─ package.json
├─ build/                Wails packaging files, config.yml, icons
├─ Taskfile.yml          build tasks (pnpm)
├─ fixtures/             welcome.md, markdown-demo.md, مرحبا.md, empty.md, sample-diagram.svg
├─ docs/                 architecture.md, markdown-support.md, theme-system.md (plus performance.md in Phase 8)
└─ PLAN.md  AGENTS.md  README.md
```

## 6. Screen layout

```
┌──────────────────────────────────────────────────────────┐
│ native window title bar (Minimize / Maximize / Close)    │
├──────────────────────────────────────────────────────────┤
│ toolbar: sidebar · back/fwd · open · search · theme · ⚙ │
├──────────────┬──────────────────────────┬────────────────┤
│ Folder tree  │  [floating SearchBar]    │ Outline        │
│ Recent files │        Document          │ (h1–h6 jumps)  │
├──────────────┴──────────────────────────┴────────────────┤
│ file · [File removed] · words · min read · zoom · Read-only │
└──────────────────────────────────────────────────────────┘
```

## 7. Phases & Progress

Each phase needs your approval before it starts.

| # | Phase | Status | Done / Scope |
|---|---|---|---|
| 1 | Foundation, app shell, CI | **Done** (`#1`) | Go + Wails v3.1.0 shell, React + Vite + pnpm, MIT license, `com.prevu.desktop`, CI on 3 OSes |
| 2 | Open, drag and drop, folder tree, recent files | **Done** (`#2`) | Allow-list + symlink checks, `documents.json`, `AcceptDrop`, lazy tree, Arabic/Unicode, 5 MiB + UTF-8 checks |
| 3 | Markdown and typography | **Done** (`#3`) | `markdown-it` + `DOMPurify`, frontmatter, footnotes, task lists, RTL `dir="auto"`, `/_prevu/image` handler, production CSP |
| 4 | Themes, settings & code highlighting | **Done** (`#4`) | 8 themes, `settings.json`, Toolbar switcher, Settings dialog, plus **lazy Shiki** (`codeTheme`, `lineNumbers`, `lineWrap`) |
| 5 | Live refresh | **Done** (`#5`) | `fsnotify` parent-folder watch (~200 ms debounce), replace-save support, scroll restore, `"File removed"` state |
| 6 | Search, outline, back/forward, links, zoom, shortcuts | **Done** (`#6`) | Highlight API + `<mark>` search, outline sync, Back/Forward, link confirmation, stats, shortcuts, **work-area window bounds fix** |
| 7 | KaTeX, Mermaid, callouts, wikilinks & shortcut help | **Done** (PR #7) | Lazy KaTeX (`trust: false`) & Mermaid (`strict`), callouts, `[[wikilinks]]`, isolated error boxes, **Shortcuts reference in Settings** |
| 7+ | App icon, mixed RTL fix & Theme Studio add-ons | **Done** (PR #8) | New Prevu app icon (Win/macOS/Linux, removed old `Assets.car`), smart mixed RTL direction detection (`ul`/`ol` + word-count rule), **Theme Studio** (12 themes / 4 categories, `framer-motion`, Favorites, Live Preview, light/dark variant sync for Shiki & Mermaid) |
| 8 | Tests, speed, file associations, packaging, release | **Next** | Large-file / edge fixtures, speed benchmarks in `docs/performance.md`, `.md`/`.markdown` OS file associations, `wails3 package` + `v0.1.0` draft release |

For Arabic, text blocks detect dominant direction (first strong RTL character is always `dir="rtl"`, and English-leading mixed blocks compare RTL vs LTR word counts) while inline/fenced code, math, and diagrams remain `dir="ltr"`.

Shortcuts (`Ctrl` on Windows/Linux, `Cmd` on macOS): Open file `O`, Open folder `Shift+O`, Search `F` (`Enter`/`Shift+Enter` next/prev), Sidebar `B`, Cycle theme `Shift+T`, Settings `,`, Zoom `+ - 0`, Fullscreen `F11` (`Ctrl+Cmd+F` on macOS), Close search/dialog `Esc`. (All listed inside **Settings → Keyboard Shortcuts**.)

## 8. Phase 8 & Future Plan

### Phase 8 (Final release readiness)
1. **File associations (`.md`, `.markdown`):** Configure `fileAssociations` in `build/config.yml`, regenerate build assets (`wails3 task common:update:build-assets`), and handle OS file-open / CLI path arguments safely through `documents.AcceptDrop` (allowing the file's containing folder and emitting `file-opened`).
2. **Additional test & fixture coverage:** Add a very large Markdown fixture test (verifying UI responsiveness / chunked or bounded rendering) and verify every Markdown edge case across Go & Vitest.
3. **Speed & memory measurements (`docs/performance.md`):** Measure cold start, warm start, small/large document render time, theme switch time, idle memory, and installer sizes on release builds (`bin/prevu.exe` and packaged installers), and record real numbers in `docs/performance.md`.
4. **Packaging & release verification:** Verify `wails3 package`, tag `v0.1.0` after final approval, test the draft GitHub release installers across Windows, macOS, and Linux, and polish release notes.

### Post-v1 / Future Add-ons (after v0.1.0)
- **UX polish:** Remember last window size/position across restarts, copy-code button on fenced code blocks, optional print/PDF export, command palette (`Ctrl+K`).
- **Workspace & power features:** Multiple tabs or split view, global search across an allowed folder, bookmarks, graph view for wikilinks, custom CSS/theme files.
- **Distribution:** Paid Windows/macOS code signing and auto-updates.
- *(Out of scope for read-only Prevu v1: document editing.)*

## 9. Testing

- **JavaScript:** rendering, sanitizing, outline & metrics, path & wikilink resolving, search (Highlight API + `<mark>`), themes, settings, lazy Shiki/KaTeX/Mermaid enhancers, shortcuts, navigation history.
- **Go:** reading, listing, access & symlink checks, image handler security headers/sniffing, settings persistence, watcher start/stop/replace/delete, window work-area bounds.
- **Fixtures:** `welcome.md`, `markdown-demo.md`, `مرحبا.md`, `empty.md`, `sample-diagram.svg` (plus large-file fixture in Phase 8).
- **Manual before release:** open, drag and drop, live refresh, file double-click association, and links on all three systems.

## 10. Speed targets

Cold start under 1 s, warm under 500 ms, small file under 100 ms, theme switch under 100 ms, idle memory under 100 MB, installer under 15 MB. These are goals, not promises. AppImage (and offline Shiki/KaTeX/Mermaid assets) affect bundle size; record real numbers in `docs/performance.md`.

## 11. CI and releases

- `ci.yml`: lint, tests, and Go checks on Windows, macOS and Ubuntu 24.04.
- `release.yml`: runs on a `v*` tag and makes a **draft** release with a Windows installer, macOS app zips (Apple Silicon and Intel) and Linux packages (x64 and Arm64).

To release:

1. Set `info.version` in `build/config.yml`, then run `wails3 task common:update:build-assets`.
2. Commit and merge to `main`.
3. `git tag v0.1.0` and `git push origin v0.1.0`.
4. Test the draft release, then publish it.

Builds are not signed at first, so Windows and macOS will warn users.

## 12. Risks

| Risk | Plan |
|---|---|
| Wails v3 became stable recently (October 2026) | Pin `v3.1.0`; upgrade on purpose, not automatically |
| Linux needs GTK 4 and WebKitGTK 6.0 | State the minimum versions in the README |
| WebViews differ between systems | CI plus manual checks |
| Big documents freeze the UI | 5 MiB size limit, lazy-load heavy enhancers, measure in Phase 8 |
| Small screens clip centered default windows | Clamp initial window bounds to screen `WorkArea` |

## 13. Decisions made before Phase 1

- License: **MIT**
- App identifier: **`com.prevu.desktop`**
- Double-clicking `.md` files opens Prevu: **Yes (Phase 8)**
- Linux Arm64 builds: **Yes**
