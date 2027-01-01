# Theme System

Prevu keeps every colour in [`frontend/src/themes/themes.css`](../frontend/src/themes/themes.css).
Components only consume CSS custom properties (`--app-*` for the shell UI and `--md-*` for
the Markdown viewer).

## Available Themes

| ID | Label | Appearance | Default Shiki Theme |
|---|---|---|---|
| `system` | System | Follows OS preference | `github-light` / `github-dark` |
| `github-light` | GitHub Light | Light | `github-light` |
| `github-dark` | GitHub Dark | Dark | `github-dark` |
| `nord` | Nord | Dark | `nord` |
| `dracula` | Dracula | Dark | `dracula` |
| `tokyo-night` | Tokyo Night | Dark | `tokyo-night` |
| `solarized-light` | Solarized Light | Light | `solarized-light` |
| `sepia` | Sepia | Light | `solarized-light` |

Switching themes updates `data-theme` on `<html>` immediately and persists the selection
through `internal/settings/service.go` (`Prevu/settings.json` in the OS user config folder).

## Typography & Code Tokens

`frontend/src/state/settings.js` updates document typography variables on `<html>`:

- `--md-font-family`: `sans`, `serif`, or `mono`
- `--md-font-size`: `fontSize` (12–24 px) scaled by `zoom` (50–200%)
- `--md-line-height`: `1.2`–`2.2`
- `--md-max-width`: `narrow` (680 px), `medium` (820 px), `wide` (1040 px), or `full` (`100%`)

## Lazy Shiki Syntax Highlighting

`frontend/src/markdown/enhance/code.js` dynamically imports `@shikijs/core`,
`@shikijs/engine-javascript`, `@shikijs/themes/*`, and `@shikijs/langs/*` only when a
document contains `<pre><code>` blocks. Documents without code blocks load zero Shiki
chunks. When `codeTheme` is `"auto"`, Shiki tracks the active app theme (and OS dark mode
when `theme` is `"system"`).
