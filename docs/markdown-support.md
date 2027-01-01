# Markdown Support

Prevu renders Markdown through a strict offline pipeline in
`frontend/src/markdown/` (no React code inside the pipeline):

```
Markdown text
  ─▶ extractFrontmatter (YAML-style header block)
  ─▶ markdown-it (CommonMark + GFM tables, strikethrough, task lists, footnotes, callouts, math, wikilinks, html: true)
  ─▶ DOMPurify (strict tag/attribute allow-list, CSS and URI filtering)
  ─▶ Viewer (React renders sanitized HTML + frontmatter metadata)
  ─▶ Lazy enhancers (only when present: Shiki code, KaTeX math, Mermaid diagrams)
```

## Supported Features (Phase 7)

- **Headings** (`h1`–`h6`) with Unicode-friendly anchor IDs (`user-content-*`) and in-document `#hash` scrolling.
- **Text & blocks:** paragraphs, bold, italic, strikethrough, blockquotes, ordered/unordered lists, horizontal rules, `<kbd>`, `<mark>`, `<details>` / `<summary>`.
- **Callouts:** `> [!NOTE]`, `> [!TIP]`, `> [!IMPORTANT]`, `> [!WARNING]`, and `> [!CAUTION]` (with optional custom title).
- **GFM tables** with column alignment (`left`, `center`, `right`).
- **Task lists** (`- [ ]`, `- [x]`) rendered as disabled checkboxes.
- **Footnotes** (`[^1]`) with in-document backref links.
- **Frontmatter** (`--- ... ---` at the start of a file) shown as a properties card above the document.
- **Code:** inline `code` and fenced code blocks rendered left-to-right (`dir="ltr"`), enhanced lazily with Shiki.
- **Math:** inline (`$...$`) and display (`$$...$$`) math rendered lazily with KaTeX (`trust: false`); invalid math renders an isolated error box.
- **Mermaid diagrams:** ```` ```mermaid ```` blocks rendered lazily in `strict` mode, synced with light/dark themes; invalid diagrams show an isolated error box with the source.
- **Wikilinks:** `[[Page]]`, `[[Page|Alias]]`, `[[Page#Heading]]`, and `[[#Heading]]` resolved safely through Prevu's local document/anchor navigation and Go's allow-list checks.
- **Arabic / RTL:** block elements receive `dir="auto"` so right-to-left paragraphs align naturally while code, math, and diagrams stay left-to-right.
- **Local images:** relative and allowed local images load through `/_prevu/image?path=...` in `internal/documents/images.go`.

## Safety

- **No scripts or active HTML:** `<script>`, `<style>`, `<iframe>`, `<object>`, `<embed>`, `<form>`, `<svg>` in raw HTML, inline `on*` handlers, and `javascript:`/`vbscript:`/`data:text/html` links are stripped.
- **KaTeX & Mermaid isolation:** KaTeX runs with `trust: false` and Mermaid runs with `securityLevel: "strict"`; neither library is loaded unless the open document contains math or Mermaid blocks.
- **Local images only from allowed folders:** the Go handler runs `Access.CheckFile`, restricts extensions to image types (`.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.svg`, `.ico`, `.bmp`, `.avif`), sniffs file headers to block disguised HTML, caps image size at 25 MiB, and sends `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, and `Content-Security-Policy: default-src 'none'; sandbox`.
- **Remote images blocked by default:** `http://`, `https://`, and `//` image references are replaced with a safe placeholder and reported in the viewer notice.
- **Production CSP:** `frontend/vite.config.js` injects a strict `<meta http-equiv="Content-Security-Policy">` into production builds (`script-src 'self'`, `img-src 'self' data:`, `object-src 'none'`, `frame-src 'none'`, `form-action 'none'`).
- **External links:** clicking external `http`, `https`, or `mailto` links opens a confirmation prompt before launching the OS default browser; relative `.md` / `.markdown` links open inside Prevu if they are in an allowed folder.
