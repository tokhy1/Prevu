---
title: Prevu Markdown Demo
author: Prevu Contributors
tags:
  - markdown
  - typography
  - security
---

# Markdown & Typography Demo

This fixture exercises Prevu's Phase 3 Markdown pipeline (`markdown-it` + `DOMPurify`)
and typography tokens.

## Formatting and Links

Regular text with **bold**, *italic*, ~~strikethrough~~, `inline_code()`, and keyboard
shortcuts like <kbd>Ctrl</kbd>+<kbd>F</kbd>. Jump to [Tables](#tables) or read a
footnote[^1].

> Prevu is read-only. It never edits, renames, or deletes your files.

## Task Lists

- [x] Headings, paragraphs, lists, and blockquotes
- [x] Tables with alignment, footnotes, and frontmatter
- [x] Safe `<details>` blocks and local images
- [x] Live refresh (Phase 5)
- [x] Search, outline, shortcuts, and math/diagrams (Phases 6–7)

> [!NOTE]
> Callouts highlight important notes, tips, and warnings without extra clutter.

> [!TIP] Shortcut Reference
> Open Settings (`Ctrl+,` or `Cmd+,`) to see all keyboard shortcuts.

## Wikilinks & Math

Jump to [[welcome|Welcome Guide]] or inline math $E = mc^2$.

$$
\sum_{i=1}^{n} i = \frac{n(n + 1)}{2}
$$

## Diagrams

```mermaid
flowchart LR
  A[Markdown] --> B[DOMPurify] --> C[Prevu Viewer]
```

## Tables

| Feature | Status | Notes |
| :--- | :---: | ---: |
| Sanitization | Active | Scripts removed |
| Local images | Allowed folders | `nosniff` + sandbox CSP |
| Remote images | Blocked | Default safe mode |

## Code Blocks

```go
package main

import "fmt"

func main() {
	fmt.Println("Prevu keeps code blocks left-to-right.")
}
```

## Arabic / Right-to-Left

مرحباً بك في **Prevu**. تظل الفقرات العربية محاذية تلقائياً من اليمين إلى اليسار عبر `dir="auto"`،
بينما يبقى الكود مثل `const ok = true;` من اليسار إلى اليمين.

## Local Image and Safe HTML

![Local diagram](sample-diagram.svg)

<details>
<summary>Expandable section (&lt;details&gt;)</summary>

Safe HTML like `<details>` and `<summary>` works after sanitization, while unsafe HTML
(such as `<script>`, `<iframe>`, `<form>`, or `onclick` handlers) is stripped.

</details>

<script>window.__prevu_unsafe = true;</script>

[^1]: Footnotes link back and forth within the document.
