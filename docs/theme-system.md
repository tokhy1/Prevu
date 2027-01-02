# Theme Studio & Theme System

Prevu keeps every colour in [`frontend/src/themes/themes.css`](../frontend/src/themes/themes.css).
Components only consume CSS custom properties (`--app-*` for the shell UI, `--md-*` for
the Markdown viewer, and `--studio-*` for Theme Studio surfaces).

## Available Themes (12 Themes, 4 Categories)

| Category | ID | Label | Variants | Default Shiki Theme |
|---|---|---|---|---|
| GEN Z & CREATIVE | `acid-green` | Acid Green | dark (default), light | `tokyo-night` / `github-light` |
| GEN Z & CREATIVE | `cyberpunk` | Cyberpunk | dark | `dracula` |
| GEN Z & CREATIVE | `y2k-chrome` | Y2K Chrome | light (default), dark | `github-light` / `nord` |
| MODERN & MINIMAL | `linear-dark` | Linear Dark | dark (default), light | `tokyo-night` / `github-light` |
| MODERN & MINIMAL | `vercel-mono` | Vercel Mono | dark (default), light | `github-dark` / `github-light` |
| MODERN & MINIMAL | `soft-luxury` | Soft Luxury | light (default), dark | `solarized-light` / `dracula` |
| FUTURISTIC & AI | `ai-future` | AI Future | dark (default), light | `tokyo-night` / `github-light` |
| FUTURISTIC & AI | `aurora` | Aurora | dark (default), light | `nord` / `github-light` |
| FUTURISTIC & AI | `glassmorphism` | Glassmorphism | dark (default), light | `tokyo-night` / `github-light` |
| COLORFUL & AESTHETIC | `pastel-dream` | Pastel Dream | light (default), dark | `github-light` / `dracula` |
| COLORFUL & AESTHETIC | `synthwave` | Synthwave | dark | `dracula` |
| COLORFUL & AESTHETIC | `forest` | Forest | dark (default), light | `nord` / `solarized-light` |

Default theme: `linear-dark` (`dark` variant).

## Theme Studio

Open **Themes** in the toolbar (or **Browse 12 Themes** in Settings) to explore all themes:

- Category tabs: **All Themes**, **Favorites**, **Gen Z & Creative**, **Modern & Minimal**, **Futuristic & AI**, **Colorful & Aesthetic**
- Live search across theme names, descriptions, categories, and tags
- Color swatch previews and mini document preview cards
- Light / dark variant toggles on themes that support both variants
- **Live Preview** (reverts automatically on `Esc` or close) and **Apply Theme**
- Favorites persisted in `localStorage` (`prevu.favoriteThemes`)
- Selected theme and variant persisted in `localStorage` (`prevu.theme`, `prevu.themeVariant`) and synced to `Prevu/settings.json` via Go (`internal/settings/service.go`)
- Smooth transitions powered by `framer-motion` (offline, zero CDN assets)

## Typography & Code Tokens

`frontend/src/state/settings.js` updates document typography variables on `<html>`:

- `--md-font-family`: `sans`, `serif`, or `mono`
- `--md-font-size`: `fontSize` (12–24 px) scaled by `zoom` (50–200%)
- `--md-line-height`: `1.2`–`2.2`
- `--md-max-width`: `narrow` (680 px), `medium` (820 px), `wide` (1040 px), or `full` (`100%`)
