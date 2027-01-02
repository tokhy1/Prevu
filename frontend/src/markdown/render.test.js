import { describe, expect, it } from "vitest";
import { extractFrontmatter } from "./frontmatter.js";
import {
  classifyLink,
  isRemoteUrl,
  parseWikilink,
  resolveLocalDocumentPath,
  resolveLocalImagePath,
} from "./paths.js";
import { renderMarkdown } from "./render.js";

function parseHtml(html) {
  const container = document.createElement("div");
  container.innerHTML = html;
  return container;
}

describe("extractFrontmatter", () => {
  it("extracts key-value pairs and lists from leading YAML frontmatter", () => {
    const input = [
      "---",
      'title: "Prevu Demo"',
      "author: Alice",
      "tags:",
      "  - markdown",
      "  - rtl",
      "---",
      "# Heading",
      "",
    ].join("\r\n");

    const result = extractFrontmatter(input);
    expect(result.frontmatter?.entries).toEqual([
      { key: "title", value: "Prevu Demo" },
      { key: "author", value: "Alice" },
      { key: "tags", value: "markdown, rtl" },
    ]);
    expect(result.body).toBe("# Heading\r\n");
  });

  it("treats a leading thematic break followed by a blank line as body", () => {
    const input = "---\n\n# Heading\n";
    const result = extractFrontmatter(input);
    expect(result.frontmatter).toBeNull();
    expect(result.body).toBe(input);
  });

  it("handles empty frontmatter", () => {
    const result = extractFrontmatter("---\n---\nHello");
    expect(result.frontmatter).toEqual({ entries: [], raw: "" });
    expect(result.body).toBe("Hello");
  });
});

describe("path helpers", () => {
  it("detects remote URLs without confusing Windows drive paths", () => {
    expect(isRemoteUrl("https://example.com/a.png")).toBe(true);
    expect(isRemoteUrl("http://example.com/a.png")).toBe(true);
    expect(isRemoteUrl("//cdn.example.com/a.png")).toBe(true);
    expect(isRemoteUrl("C:\\docs\\a.png")).toBe(false);
    expect(isRemoteUrl("./images/a.png")).toBe(false);
  });

  it("resolves local image paths across POSIX and Windows folders", () => {
    expect(resolveLocalImagePath("/docs", "img/pic.png")).toBe(
      "/docs/img/pic.png",
    );
    expect(resolveLocalImagePath("/docs/sub", "../shared/my%20pic.png")).toBe(
      "/docs/shared/my pic.png",
    );
    expect(resolveLocalImagePath("C:\\Users\\Me\\Docs", "./صورة.png")).toBe(
      "C:\\Users\\Me\\Docs\\صورة.png",
    );
    expect(resolveLocalImagePath("C:\\Docs\\Sub", "../img.png?v=1#top")).toBe(
      "C:\\Docs\\img.png",
    );
    expect(resolveLocalImagePath("/docs", "https://example.com/a.png")).toBeNull();
    expect(resolveLocalImagePath("/docs", "javascript:alert(1)")).toBeNull();
  });

  it("classifies links and blocks unsafe schemes", () => {
    expect(classifyLink("#heading")).toEqual({ kind: "anchor", href: "#heading" });
    expect(classifyLink("https://example.com")).toEqual({
      kind: "external",
      href: "https://example.com",
    });
    expect(classifyLink("mailto:hi@example.com")).toEqual({
      kind: "external",
      href: "mailto:hi@example.com",
    });
    expect(classifyLink("./other.md")).toEqual({
      kind: "local",
      href: "./other.md",
    });
    expect(classifyLink("javascript:alert(1)")).toEqual({
      kind: "blocked",
      href: "",
    });
    expect(classifyLink("data:text/html,<script>alert(1)</script>")).toEqual({
      kind: "blocked",
      href: "",
    });
  });

  it("resolves relative local document links and hashes", () => {
    expect(resolveLocalDocumentPath("/docs/sub", "../guide.md#Tables")).toEqual({
      path: "/docs/guide.md",
      hash: "Tables",
      isMarkdown: true,
    });
    expect(
      resolveLocalDocumentPath("C:\\Docs", "./notes/intro.MARKDOWN"),
    ).toEqual({
      path: "C:\\Docs\\notes\\intro.MARKDOWN",
      hash: "",
      isMarkdown: true,
    });
    expect(resolveLocalDocumentPath("/docs", "./pic.png")).toEqual({
      path: "/docs/pic.png",
      hash: "",
      isMarkdown: false,
    });
    expect(resolveLocalDocumentPath("/docs", "https://example.com")).toBeNull();
    expect(resolveLocalDocumentPath("/docs", "#local-heading")).toBeNull();
  });

  it("parses wikilinks with optional aliases, headings and scheme guards", () => {
    expect(parseWikilink("Welcome")).toEqual({
      href: "Welcome.md",
      label: "Welcome",
      kind: "local",
    });
    expect(parseWikilink("notes/Guide.markdown#Setup|Read Setup")).toEqual({
      href: "notes/Guide.markdown#setup",
      label: "Read Setup",
      kind: "local",
    });
    expect(parseWikilink("#Section Title|Jump")).toEqual({
      href: "#section-title",
      label: "Jump",
      kind: "anchor",
    });
    expect(parseWikilink("javascript:alert(1)")).toBeNull();
    expect(parseWikilink("")).toBeNull();
  });
});

describe("renderMarkdown", () => {
  it("renders headings, tables with alignment, task lists, footnotes, details and RTL blocks", () => {
    const source = [
      "---",
      "title: Feature Tour",
      "---",
      "",
      "# مرحبا",
      "",
      "نص عربي مع `code` داخل السطر.",
      "",
      "## Features",
      "",
      "## Features",
      "",
      "| Left | Center | Right |",
      "| :--- | :---: | ---: |",
      "| A | B | C |",
      "",
      "- [x] Done",
      "- [ ] Todo",
      "",
      "Text with footnote[^1].",
      "",
      "```js",
      "const x = 1;",
      "```",
      "",
      "<details><summary>More</summary>",
      "",
      "Hidden detail.",
      "",
      "</details>",
      "",
      "[^1]: Footnote body.",
    ].join("\n");

    const result = renderMarkdown(source, { docFolder: "/docs" });
    expect(result.frontmatter?.entries).toEqual([
      { key: "title", value: "Feature Tour" },
    ]);
    expect(result.blockedRemoteImages).toBe(0);
    expect(result.headings).toEqual([
      { id: "user-content-مرحبا", level: 1, text: "مرحبا" },
      { id: "user-content-features", level: 2, text: "Features" },
      { id: "user-content-features-1", level: 2, text: "Features" },
    ]);
    expect(result.wordCount).toBeGreaterThan(10);
    expect(result.readingMinutes).toBe(1);

    const body = parseHtml(result.html);
    const headings = Array.from(body.querySelectorAll("h1, h2"));
    expect(headings.map((el) => el.id)).toEqual([
      "user-content-مرحبا",
      "user-content-features",
      "user-content-features-1",
    ]);
    expect(headings[0]).toHaveAttribute("dir", "rtl");

    const paragraph = body.querySelector("p");
    expect(paragraph).toHaveAttribute("dir", "rtl");
    expect(paragraph.querySelector("code")).toHaveAttribute("dir", "ltr");

    const pre = body.querySelector("pre");
    expect(pre).toHaveAttribute("dir", "ltr");

    const cells = body.querySelectorAll("td");
    expect(cells[0]).toHaveAttribute("style", "text-align: left");
    expect(cells[1]).toHaveAttribute("style", "text-align: center");
    expect(cells[2]).toHaveAttribute("style", "text-align: right");

    const checkboxes = body.querySelectorAll('input[type="checkbox"]');
    expect(checkboxes).toHaveLength(2);
    expect(checkboxes[0]).toBeChecked();
    expect(checkboxes[0]).toBeDisabled();
    expect(checkboxes[1]).not.toBeChecked();
    expect(checkboxes[1]).toBeDisabled();

    expect(body.querySelector("section.footnotes")).not.toBeNull();
    expect(body.querySelector("a[href='#fn1']")).not.toBeNull();
    expect(body.querySelector("details summary")?.textContent).toBe("More");
  });

  it("strips unsafe HTML, scripts, event handlers, forms, and style injection", () => {
    const unsafe = [
      "<script>window.pwned = true;</script>",
      '<img src="x" onerror="alert(1)" />',
      '<svg onload="alert(1)"><circle /></svg>',
      '<iframe src="https://evil.example"></iframe>',
      '<form action="/steal"><input type="password" /><button>Go</button></form>',
      '<object data="x.swf"></object>',
      "<style>body { background: url(https://evil.example/a.png); }</style>",
      '<div style="position: fixed; background: url(https://evil.example/b.png)" onclick="alert(1)">Safe text</div>',
      '<a href="javascript:alert(1)">Bad link</a>',
      '[Still bad](vbscript:msgbox(1))',
    ].join("\n\n");

    const result = renderMarkdown(unsafe, { docFolder: "/docs" });
    const body = parseHtml(result.html);

    expect(body.querySelector("script")).toBeNull();
    expect(body.querySelector("svg")).toBeNull();
    expect(body.querySelector("iframe")).toBeNull();
    expect(body.querySelector("form")).toBeNull();
    expect(body.querySelector("input")).toBeNull();
    expect(body.querySelector("button")).toBeNull();
    expect(body.querySelector("object")).toBeNull();
    expect(body.querySelector("style")).toBeNull();

    const div = body.querySelector("div");
    expect(div).toHaveTextContent("Safe text");
    expect(div).not.toHaveAttribute("style");
    expect(div).not.toHaveAttribute("onclick");

    const img = body.querySelector("img");
    expect(img).not.toBeNull();
    expect(img).not.toHaveAttribute("onerror");

    const links = Array.from(body.querySelectorAll("a"));
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute("data-blocked-link", "true");
    expect(links[0]).not.toHaveAttribute("href");
    expect(body).toHaveTextContent("Still bad");
  });

  it("resolves local images via the Go image route and blocks remote images", () => {
    const source = [
      "![Local](images/diagram.png)",
      "![Remote](https://example.com/tracker.png)",
      '<img src="./raw.webp" alt="Raw local" />',
      '<img src="https://evil.example/pixel.gif" alt="Tracker" />',
      '<img src="data:image/svg+xml,<svg xmlns=http://www.w3.org/2000/svg/>" alt="Data SVG" />',
    ].join("\n\n");

    const result = renderMarkdown(source, { docFolder: "/docs" });
    expect(result.blockedRemoteImages).toBe(2);

    const body = parseHtml(result.html);
    const imgs = Array.from(body.querySelectorAll("img"));
    expect(imgs).toHaveLength(2);
    expect(imgs[0]).toHaveAttribute(
      "src",
      "/_prevu/image?path=%2Fdocs%2Fimages%2Fdiagram.png",
    );
    expect(imgs[1]).toHaveAttribute(
      "src",
      "/_prevu/image?path=%2Fdocs%2Fraw.webp",
    );

    const blocked = Array.from(body.querySelectorAll(".prevu-blocked-image"));
    expect(blocked).toHaveLength(3);
    expect(blocked[0]).toHaveTextContent("Remote image blocked: Remote");
    expect(blocked[1]).toHaveTextContent("Remote image blocked: Tracker");
    expect(blocked[2]).toHaveTextContent("Image blocked: Data SVG");
  });

  it("renders callouts, math tokens, mermaid fence markers and wikilinks safely", () => {
    const source = [
      "> [!WARNING] Watch out",
      "> Check **details** here.",
      "",
      "Inline math $a^2 + b^2 = c^2$, literal \\$5, price $5 and $10, code `$notmath$`.",
      "",
      "$$",
      "\\frac{1}{2}",
      "$$",
      "",
      "```mermaid",
      "flowchart LR",
      "  A --> B",
      "```",
      "",
      "See [[Guide|The Guide]] or [[#Local Section]].",
    ].join("\n");

    const result = renderMarkdown(source, { docFolder: "/docs" });
    const body = parseHtml(result.html);

    const callout = body.querySelector("blockquote.prevu-callout");
    expect(callout).toHaveAttribute("data-callout", "warning");
    expect(callout.querySelector(".prevu-callout-title")).toHaveTextContent(
      "Watch out",
    );
    expect(callout.querySelector("strong")).toHaveTextContent("details");

    const inlineMath = body.querySelectorAll(".prevu-math-inline");
    expect(inlineMath).toHaveLength(1);
    expect(inlineMath[0]).toHaveAttribute("data-math-display", "false");
    expect(inlineMath[0]).toHaveAttribute("dir", "ltr");
    expect(inlineMath[0]).toHaveTextContent("a^2 + b^2 = c^2");

    const blockMath = body.querySelectorAll(".prevu-math-block");
    expect(blockMath).toHaveLength(1);
    expect(blockMath[0]).toHaveAttribute("data-math-display", "true");
    expect(blockMath[0]).toHaveTextContent("\\frac{1}{2}");

    const mermaidPre = body.querySelector('pre[data-mermaid="true"]');
    expect(mermaidPre).not.toBeNull();
    expect(mermaidPre.textContent).toContain("flowchart LR");

    const wiki = body.querySelector('a[data-wikilink="true"]');
    expect(wiki).toHaveAttribute("href", "Guide.md");
    expect(wiki).toHaveAttribute("data-link-kind", "local");
    expect(wiki).toHaveTextContent("The Guide");
  });

  it("keeps RTL direction for mixed Arabic/English sentences including fixtures/مرحبا.md patterns", () => {
    const source = [
      "React هو إطار عمل لبناء واجهات المستخدم الحديثة بسهولة وسرعة.",
      "",
      "Prevu displays Arabic word مرحبا inside an English paragraph.",
      "",
      "- افتح ملف Markdown باستخدام **Open file**.",
      "- افتح مجلداً باستخدام **Open folder** وتصفّح ملفات Markdown داخله.",
      "- API توفر واجهة برمجة التطبيقات البسيطة",
      "- CLI يتيح تشغيل الأداة من الطرفية",
    ].join("\n");

    const result = renderMarkdown(source, { docFolder: "/docs" });
    const body = parseHtml(result.html);
    const paragraphs = body.querySelectorAll("p");

    expect(paragraphs[0]).toHaveAttribute("dir", "rtl");
    expect(paragraphs[1]).toHaveAttribute("dir", "ltr");

    const list = body.querySelector("ul");
    expect(list).toHaveAttribute("dir", "rtl");
    const items = body.querySelectorAll("li");
    expect(items[0]).toHaveAttribute("dir", "rtl");
    expect(items[1]).toHaveAttribute("dir", "rtl");
    expect(items[2]).toHaveAttribute("dir", "rtl");
    expect(items[3]).toHaveAttribute("dir", "rtl");
  });
});
