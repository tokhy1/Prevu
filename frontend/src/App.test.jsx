import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import * as backend from "./services/backend.js";
import { DEFAULT_SETTINGS } from "./state/settings.js";

vi.mock("./services/backend.js", () => ({
  pickFile: vi.fn(),
  pickFolder: vi.fn(),
  readDocument: vi.fn(),
  listDir: vi.fn(),
  recentFiles: vi.fn(),
  onFileOpened: vi.fn(),
  onFileChanged: vi.fn(),
  watchFile: vi.fn(),
  unwatchFile: vi.fn(),
  openExternalUrl: vi.fn(),
  toggleFullscreen: vi.fn(),
  getSettings: vi.fn(),
  saveSettings: vi.fn(),
  resetSettings: vi.fn(),
}));

function makeDocument(overrides = {}) {
  return {
    path: "/docs/guide.md",
    name: "guide.md",
    folder: "/docs",
    folderName: "docs",
    content: "# Guide\n\nHello.",
    modified: "2027-01-01T00:00:00.000Z",
    size: 15,
    ...overrides,
  };
}

function makeRecent(overrides = {}) {
  return {
    path: "/docs/guide.md",
    name: "guide.md",
    folder: "/docs",
    ...overrides,
  };
}

let dropHandler;
let changeHandler;

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  dropHandler = null;
  changeHandler = null;
  backend.pickFile.mockResolvedValue("");
  backend.pickFolder.mockResolvedValue("");
  backend.readDocument.mockReset();
  backend.listDir.mockReset().mockResolvedValue([]);
  backend.recentFiles.mockReset().mockResolvedValue([]);
  backend.watchFile.mockReset().mockResolvedValue(undefined);
  backend.unwatchFile.mockReset().mockResolvedValue(undefined);
  backend.openExternalUrl.mockReset().mockResolvedValue(undefined);
  backend.toggleFullscreen.mockReset().mockResolvedValue(undefined);
  backend.getSettings.mockReset().mockResolvedValue({ ...DEFAULT_SETTINGS });
  backend.saveSettings.mockReset().mockImplementation(async (next) => ({
    ...DEFAULT_SETTINGS,
    ...next,
  }));
  backend.resetSettings.mockReset().mockResolvedValue({ ...DEFAULT_SETTINGS });
  backend.onFileOpened.mockReset().mockImplementation((handler) => {
    dropHandler = handler;
    return () => {
      if (dropHandler === handler) {
        dropHandler = null;
      }
    };
  });
  backend.onFileChanged.mockReset().mockImplementation((handler) => {
    changeHandler = handler;
    return () => {
      if (changeHandler === handler) {
        changeHandler = null;
      }
    };
  });
});

describe("App shell", () => {
  it("renders the toolbar, sidebar, document, outline and status bar", async () => {
    const { container } = render(<App />);
    await screen.findByText("No recent files");

    const banner = screen.getByRole("banner");
    expect(banner).toHaveTextContent("Prevu");
    expect(banner).toHaveTextContent("Read-only");
    expect(banner).toHaveTextContent("Open file");
    expect(banner).toHaveTextContent("Open folder");

    expect(
      screen.getByRole("complementary", { name: "Files" }),
    ).toBeInTheDocument();
    expect(screen.getByText("No folder open")).toBeInTheDocument();
    expect(screen.getByRole("main", { name: "Document" })).toHaveTextContent(
      "Open a Markdown file to preview it",
    );
    expect(
      screen.getByRole("complementary", { name: "Outline" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("contentinfo")).toHaveTextContent("Read-only");
    expect(screen.getByRole("contentinfo")).toHaveTextContent("No file open");

    const dropTarget = container.querySelector("[data-file-drop-target]");
    expect(dropTarget).not.toBeNull();
    expect(dropTarget).toContainElement(banner);
    expect(backend.recentFiles).toHaveBeenCalledTimes(1);
    expect(backend.onFileOpened).toHaveBeenCalledTimes(1);
  });

  it("tells the user that files are never modified", async () => {
    render(<App />);
    await screen.findByText("No recent files");

    expect(screen.getByText(/never changes your files/i)).toBeInTheDocument();
  });

  it("shows a recent files failure without blocking file opens", async () => {
    backend.recentFiles.mockRejectedValueOnce(
      Object.assign(new Error("Could not read recent files."), { code: "IO" }),
    );
    backend.pickFile.mockResolvedValue("/docs/guide.md");
    backend.readDocument.mockResolvedValue(makeDocument());

    render(<App />);

    expect(
      await screen.findByText("Recent files could not be loaded."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Open file" }));

    const article = await screen.findByRole("article", { name: "guide.md" });
    expect(
      within(article).getByRole("heading", { level: 1, name: "Guide" }),
    ).toBeInTheDocument();
  });

  it("does nothing when the file or folder dialog is cancelled", async () => {
    render(<App />);
    await screen.findByText("No recent files");

    fireEvent.click(screen.getByRole("button", { name: "Open file" }));
    await waitFor(() => expect(backend.pickFile).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole("button", { name: "Open folder" }));
    await waitFor(() => expect(backend.pickFolder).toHaveBeenCalledTimes(1));

    expect(backend.readDocument).not.toHaveBeenCalled();
    expect(backend.listDir).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByText("No folder open")).toBeInTheDocument();
    expect(screen.getByText("No recent files")).toBeInTheDocument();
  });
});

describe("Opening files", () => {
  it("opens a Markdown file from the dialog and shows it in the viewer, tree, recents and status bar", async () => {
    backend.pickFile.mockResolvedValue("/docs/guide.md");
    backend.readDocument.mockResolvedValue(
      makeDocument({ content: "# Guide\n\nمرحبا" }),
    );
    backend.recentFiles
      .mockResolvedValueOnce([])
      .mockResolvedValue([makeRecent()]);
    backend.listDir.mockResolvedValue([
      { name: "guide.md", path: "/docs/guide.md", isDir: false },
    ]);

    render(<App />);
    await screen.findByText("No recent files");

    fireEvent.click(screen.getByRole("button", { name: "Open file" }));

    const article = await screen.findByRole("article", { name: "guide.md" });
    expect(
      within(article).getByRole("heading", { level: 1, name: "Guide" }),
    ).toBeInTheDocument();
    expect(article).toHaveTextContent("مرحبا");
    expect(backend.readDocument).toHaveBeenCalledWith("/docs/guide.md");
    expect(screen.getByRole("contentinfo")).toHaveTextContent("guide.md");

    const tree = await screen.findByRole("list", { name: "Folders" });
    const root = await within(tree).findByRole("button", { name: "docs" });
    expect(root).toHaveAttribute("aria-expanded", "true");
    const fileButton = await within(tree).findByRole("button", {
      name: "guide.md",
    });
    expect(fileButton).toHaveAttribute("aria-current", "true");
    expect(backend.listDir).toHaveBeenCalledWith("/docs");

    const recentRegion = screen.getByRole("region", { name: "Recent" });
    const recentButton = await within(recentRegion).findByRole("button", {
      name: /guide\.md/,
    });
    expect(recentButton).toHaveAttribute("aria-current", "true");
    expect(recentButton).toHaveTextContent("/docs");
  });

  it("shows a dismissible error banner when the file dialog fails", async () => {
    backend.pickFile.mockRejectedValue(
      Object.assign(new Error("The file dialog failed."), { code: "IO" }),
    );

    render(<App />);
    await screen.findByText("No recent files");

    fireEvent.click(screen.getByRole("button", { name: "Open file" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("The file dialog failed.");
    expect(alert).toHaveAttribute("data-code", "IO");
    expect(backend.readDocument).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Dismiss error" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows the backend error when a document cannot be read and clears it on the next open", async () => {
    backend.pickFile
      .mockResolvedValueOnce("/docs/bad.md")
      .mockResolvedValueOnce("/docs/good.md");
    backend.readDocument
      .mockRejectedValueOnce(
        Object.assign(new Error("This file is not valid UTF-8 text."), {
          code: "NOT_UTF8",
        }),
      )
      .mockResolvedValueOnce(
        makeDocument({
          path: "/docs/good.md",
          name: "good.md",
          content: "# Good",
        }),
      );

    render(<App />);
    await screen.findByText("No recent files");

    fireEvent.click(screen.getByRole("button", { name: "Open file" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("This file is not valid UTF-8 text.");
    expect(alert).toHaveAttribute("data-code", "NOT_UTF8");
    expect(screen.getByRole("main", { name: "Document" })).toHaveTextContent(
      "Open a Markdown file to preview it",
    );
    expect(screen.getByRole("contentinfo")).toHaveTextContent("No file open");

    fireEvent.click(screen.getByRole("button", { name: "Open file" }));

    const article = await screen.findByRole("article", { name: "good.md" });
    expect(
      within(article).getByRole("heading", { level: 1, name: "Good" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("contentinfo")).toHaveTextContent("good.md");
  });

  it("renders Markdown with dir auto and strips unsafe HTML", async () => {
    const content = [
      "---",
      "title: Arabic Demo",
      "---",
      "",
      "# مرحبا بالعالم",
      "",
      "<script>alert('x')</script>",
      "",
      "نص عربي 😀",
      "",
      "```js",
      "const ok = true;",
      "```",
    ].join("\n");
    backend.recentFiles.mockResolvedValue([
      { path: "/notes/مرحبا.md", name: "مرحبا.md", folder: "/notes" },
    ]);
    backend.readDocument.mockResolvedValue(
      makeDocument({
        path: "/notes/مرحبا.md",
        name: "مرحبا.md",
        folder: "/notes",
        folderName: "notes",
        content,
      }),
    );
    backend.listDir.mockResolvedValue([
      { name: "مرحبا.md", path: "/notes/مرحبا.md", isDir: false },
    ]);

    const { container } = render(<App />);
    const recentRegion = screen.getByRole("region", { name: "Recent" });
    const recentButton = await within(recentRegion).findByRole("button", {
      name: /مرحبا\.md/,
    });
    fireEvent.click(recentButton);

    const article = await screen.findByRole("article", { name: "مرحبا.md" });
    expect(backend.readDocument).toHaveBeenCalledWith("/notes/مرحبا.md");
    expect(
      within(article).getByRole("heading", { level: 1, name: "مرحبا بالعالم" }),
    ).toHaveAttribute("dir", "rtl");
    expect(article).toHaveTextContent("Arabic Demo");
    expect(article).toHaveTextContent("نص عربي 😀");
    expect(article).not.toHaveTextContent("alert('x')");
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("pre")).toHaveAttribute("dir", "ltr");

    expect(screen.getByRole("contentinfo")).toHaveTextContent("مرحبا.md");
    expect(
      within(recentRegion).getByRole("button", { name: /مرحبا\.md/ }),
    ).toHaveAttribute("aria-current", "true");

    const tree = await screen.findByRole("list", { name: "Folders" });
    expect(await within(tree).findByText("مرحبا.md")).toHaveAttribute(
      "dir",
      "auto",
    );
    expect(backend.listDir).toHaveBeenCalledWith("/notes");
  });

  it("renders tables, task lists, local images, blocked remote notice, empty files and safe anchor clicks", async () => {
    const content = [
      "# Overview",
      "",
      "| Col | Val |",
      "| :--- | ---: |",
      "| One | 1 |",
      "",
      "- [x] Checked item",
      "",
      "![Local](pic.png)",
      "![Remote](https://example.com/remote.png)",
      "",
      "[Jump](#overview)",
      "[External](https://example.com)",
    ].join("\n");

    backend.pickFile
      .mockResolvedValueOnce("/docs/feature.md")
      .mockResolvedValueOnce("/docs/empty.md");
    backend.readDocument
      .mockResolvedValueOnce(
        makeDocument({
          path: "/docs/feature.md",
          name: "feature.md",
          folder: "/docs",
          content,
        }),
      )
      .mockResolvedValueOnce(
        makeDocument({
          path: "/docs/empty.md",
          name: "empty.md",
          folder: "/docs",
          content: "",
          size: 0,
        }),
      );

    render(<App />);
    await screen.findByText("No recent files");

    fireEvent.click(screen.getByRole("button", { name: "Open file" }));

    const article = await screen.findByRole("article", { name: "feature.md" });
    expect(within(article).getByRole("table")).toBeInTheDocument();
    expect(within(article).getByRole("checkbox")).toBeDisabled();
    expect(within(article).getByRole("checkbox")).toBeChecked();

    const localImg = within(article).getByRole("img", { name: "Local" });
    expect(localImg).toHaveAttribute(
      "src",
      "/_prevu/image?path=%2Fdocs%2Fpic.png",
    );
    expect(within(article).getByRole("status")).toHaveTextContent(
      "Remote images are blocked by default (1 blocked).",
    );

    const heading = within(article).getByRole("heading", {
      level: 1,
      name: "Overview",
    });
    const scrollSpy = vi.fn();
    heading.scrollIntoView = scrollSpy;
    fireEvent.click(within(article).getByRole("link", { name: "Jump" }));
    expect(scrollSpy).toHaveBeenCalledTimes(1);

    const extLink = within(article).getByRole("link", { name: "External" });
    fireEvent.click(extLink);
    const linkDialog = await screen.findByRole("dialog", {
      name: "Open external link",
    });
    expect(linkDialog).toHaveTextContent("https://example.com");
    expect(backend.openExternalUrl).not.toHaveBeenCalled();
    fireEvent.click(within(linkDialog).getByRole("button", { name: "Cancel" }));
    expect(
      screen.queryByRole("dialog", { name: "Open external link" }),
    ).not.toBeInTheDocument();

    fireEvent.click(extLink);
    const linkDialog2 = await screen.findByRole("dialog", {
      name: "Open external link",
    });
    fireEvent.click(
      within(linkDialog2).getByRole("button", { name: "Open in browser" }),
    );
    await waitFor(() =>
      expect(backend.openExternalUrl).toHaveBeenCalledWith(
        "https://example.com",
      ),
    );

    fireEvent.click(screen.getByRole("button", { name: "Open file" }));
    const emptyArticle = await screen.findByRole("article", {
      name: "empty.md",
    });
    expect(emptyArticle).toHaveTextContent("This file is empty.");
  });
});

describe("Folder tree", () => {
  it("loads folders lazily, opens a file from the tree and caches expanded folders", async () => {
    backend.pickFolder.mockResolvedValue("/docs");
    backend.listDir.mockImplementation(async (path) => {
      if (path === "/docs") {
        return [
          { name: "Sub", path: "/docs/Sub", isDir: true },
          { name: "a.md", path: "/docs/a.md", isDir: false },
        ];
      }
      if (path === "/docs/Sub") {
        return [{ name: "b.md", path: "/docs/Sub/b.md", isDir: false }];
      }
      return [];
    });
    backend.readDocument.mockResolvedValue(
      makeDocument({
        path: "/docs/Sub/b.md",
        name: "b.md",
        folder: "/docs/Sub",
        folderName: "Sub",
        content: "# B",
      }),
    );

    render(<App />);
    await screen.findByText("No recent files");

    fireEvent.click(screen.getByRole("button", { name: "Open folder" }));

    const tree = await screen.findByRole("list", { name: "Folders" });
    const root = await within(tree).findByRole("button", { name: "docs" });
    expect(root).toHaveAttribute("aria-expanded", "true");
    expect(await within(tree).findByRole("button", { name: "Sub" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(within(tree).getByRole("button", { name: "a.md" })).toBeInTheDocument();
    expect(backend.listDir).toHaveBeenCalledTimes(1);
    expect(backend.listDir).toHaveBeenCalledWith("/docs");

    fireEvent.click(within(tree).getByRole("button", { name: "Sub" }));

    expect(await within(tree).findByRole("button", { name: "b.md" })).toBeInTheDocument();
    expect(within(tree).getByRole("button", { name: "Sub" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(backend.listDir).toHaveBeenCalledTimes(2);
    expect(backend.listDir).toHaveBeenLastCalledWith("/docs/Sub");

    fireEvent.click(within(tree).getByRole("button", { name: "b.md" }));

    const article = await screen.findByRole("article", { name: "b.md" });
    expect(
      within(article).getByRole("heading", { level: 1, name: "B" }),
    ).toBeInTheDocument();
    expect(backend.readDocument).toHaveBeenCalledWith("/docs/Sub/b.md");
    expect(
      within(tree).getByRole("button", { name: "b.md" }),
    ).toHaveAttribute("aria-current", "true");

    // Collapsing and expanding again uses the cached listing.
    fireEvent.click(within(tree).getByRole("button", { name: "Sub" }));
    await waitFor(() =>
      expect(within(tree).getByRole("button", { name: "Sub" })).toHaveAttribute(
        "aria-expanded",
        "false",
      ),
    );
    expect(
      within(tree).queryByRole("button", { name: "b.md" }),
    ).not.toBeInTheDocument();

    fireEvent.click(within(tree).getByRole("button", { name: "Sub" }));
    expect(await within(tree).findByRole("button", { name: "b.md" })).toBeInTheDocument();
    expect(backend.listDir).toHaveBeenCalledTimes(2);
  });

  it("shows an inline error when a folder cannot be listed and retries on demand", async () => {
    backend.pickFolder.mockResolvedValue("/docs");
    backend.listDir
      .mockRejectedValueOnce(
        Object.assign(new Error("Could not read the folder."), { code: "IO" }),
      )
      .mockResolvedValueOnce([
        { name: "a.md", path: "/docs/a.md", isDir: false },
      ]);

    render(<App />);
    await screen.findByText("No recent files");

    fireEvent.click(screen.getByRole("button", { name: "Open folder" }));

    const tree = await screen.findByRole("list", { name: "Folders" });
    expect(await within(tree).findByRole("alert")).toHaveTextContent(
      "Could not read the folder.",
    );
    expect(backend.listDir).toHaveBeenCalledTimes(1);

    fireEvent.click(within(tree).getByRole("button", { name: "Retry" }));

    expect(await within(tree).findByRole("button", { name: "a.md" })).toBeInTheDocument();
    expect(within(tree).queryByRole("alert")).not.toBeInTheDocument();
    expect(backend.listDir).toHaveBeenCalledTimes(2);
  });
});

describe("Dropped files", () => {
  it("opens a file announced by the drop event and reports drop errors", async () => {
    backend.readDocument.mockResolvedValue(
      makeDocument({
        path: "/drop/note.md",
        name: "note.md",
        folder: "/drop",
        folderName: "drop",
        content: "# Dropped",
      }),
    );
    const unsubscribe = vi.fn();
    backend.onFileOpened.mockImplementation((handler) => {
      dropHandler = handler;
      return unsubscribe;
    });

    const { unmount } = render(<App />);
    await screen.findByText("No recent files");
    expect(typeof dropHandler).toBe("function");

    act(() => {
      dropHandler({ path: "/drop/note.md" });
    });

    expect(backend.readDocument).toHaveBeenCalledWith("/drop/note.md");
    const dropped = await screen.findByRole("article", { name: "note.md" });
    expect(
      within(dropped).getByRole("heading", { level: 1, name: "Dropped" }),
    ).toBeInTheDocument();

    act(() => {
      dropHandler({
        error: {
          code: "DENIED",
          message: "Only Markdown files (.md, .markdown) can be opened.",
        },
      });
    });

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "Only Markdown files (.md, .markdown) can be opened.",
    );
    expect(alert).toHaveAttribute("data-code", "DENIED");
    expect(backend.readDocument).toHaveBeenCalledTimes(1);

    unmount();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});

describe("Themes and settings", () => {
  it("opens Theme Studio from the toolbar, previews live, applies and persists via Go and localStorage", async () => {
    render(<App />);
    await screen.findByText("No recent files");

    fireEvent.click(screen.getByRole("button", { name: "Open Theme Studio" }));
    const studio = await screen.findByRole("dialog", { name: "Theme Studio" });

    fireEvent.click(
      within(studio).getByRole("tab", { name: /Colorful & Aesthetic/ }),
    );
    expect(within(studio).getByText("Synthwave")).toBeInTheDocument();
    await waitFor(() =>
      expect(within(studio).queryByText("Acid Green")).not.toBeInTheDocument(),
    );

    const searchInput = within(studio).getByRole("searchbox", {
      name: "Search themes",
    });
    fireEvent.change(searchInput, { target: { value: "synth" } });
    expect(within(studio).getByText("Synthwave")).toBeInTheDocument();
    await waitFor(() =>
      expect(within(studio).getAllByRole("article")).toHaveLength(1),
    );

    fireEvent.click(
      within(studio).getByRole("button", { name: "Live Preview" }),
    );
    expect(document.documentElement.getAttribute("data-theme")).toBe(
      "synthwave",
    );

    fireEvent.click(
      within(studio).getByRole("button", {
        name: "Add Synthwave to favorites",
      }),
    );
    expect(JSON.parse(localStorage.getItem("prevu.favoriteThemes"))).toEqual([
      "synthwave",
    ]);

    fireEvent.click(
      within(studio).getAllByRole("button", { name: "Apply Theme" })[0],
    );
    await waitFor(() =>
      expect(backend.saveSettings).toHaveBeenCalledWith(
        expect.objectContaining({ theme: "synthwave" }),
      ),
    );
    expect(localStorage.getItem("prevu.theme")).toBe("synthwave");

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Theme Studio" }),
      ).not.toBeInTheDocument(),
    );
  });

  it("toggles sidebar and outline panels and updates settings dialog controls", async () => {
    render(<App />);
    await screen.findByText("No recent files");

    fireEvent.click(screen.getByRole("button", { name: "Toggle sidebar" }));
    expect(
      screen.queryByRole("complementary", { name: "Files" }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Toggle outline" }));
    expect(
      screen.queryByRole("complementary", { name: "Outline" }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    const dialog = await screen.findByRole("dialog", { name: "Settings" });

    fireEvent.change(within(dialog).getByRole("combobox", { name: "Font" }), {
      target: { value: "serif" },
    });
    expect(
      document.documentElement.style.getPropertyValue("--md-font-family"),
    ).toBe("var(--app-font-serif)");

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Reset to defaults" }),
    );
    await waitFor(() => expect(backend.resetSettings).toHaveBeenCalledTimes(1));
    expect(document.documentElement.getAttribute("data-theme")).toBe(
      "linear-dark",
    );
    expect(
      screen.getByRole("complementary", { name: "Files" }),
    ).toBeInTheDocument();

    expect(dialog).toHaveTextContent("Keyboard Shortcuts");
    expect(dialog).toHaveTextContent("Open file");
    expect(dialog).toHaveTextContent("Find in document");
    expect(dialog).toHaveTextContent("Toggle fullscreen");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(
      screen.queryByRole("dialog", { name: "Settings" }),
    ).not.toBeInTheDocument();
  });

  it("opens the last recent file on startup when openLastFile is enabled", async () => {
    backend.getSettings.mockResolvedValue({
      ...DEFAULT_SETTINGS,
      openLastFile: true,
    });
    backend.recentFiles.mockResolvedValue([makeRecent()]);
    backend.readDocument.mockResolvedValue(makeDocument());

    render(<App />);

    const article = await screen.findByRole("article", { name: "guide.md" });
    expect(
      within(article).getByRole("heading", { level: 1, name: "Guide" }),
    ).toBeInTheDocument();
    expect(backend.readDocument).toHaveBeenCalledWith("/docs/guide.md");
  });
});

describe("Live refresh", () => {
  it("watches the open document, preserves scroll on updates, and shows File removed when deleted", async () => {
    backend.pickFile.mockResolvedValue("/docs/guide.md");
    backend.readDocument
      .mockResolvedValueOnce(makeDocument({ content: "# Version 1\n\nFirst" }))
      .mockResolvedValueOnce(makeDocument({ content: "# Version 2\n\nSecond" }))
      .mockResolvedValueOnce(makeDocument({ content: "# Version 3\n\nRestored" }));

    render(<App />);
    await screen.findByText("No recent files");

    fireEvent.click(screen.getByRole("button", { name: "Open file" }));

    const article = await screen.findByRole("article", { name: "guide.md" });
    expect(
      within(article).getByRole("heading", { level: 1, name: "Version 1" }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(backend.watchFile).toHaveBeenCalledWith("/docs/guide.md"),
    );

    const viewer = screen.getByRole("main", { name: "Document" });
    viewer.scrollTop = 240;
    fireEvent.scroll(viewer);

    await act(async () => {
      await changeHandler({ path: "/docs/guide.md", kind: "modified" });
    });

    expect(
      await within(article).findByRole("heading", {
        level: 1,
        name: "Version 2",
      }),
    ).toBeInTheDocument();
    expect(viewer.scrollTop).toBe(240);

    act(() => {
      changeHandler({ path: "/docs/guide.md", kind: "removed" });
    });

    expect(
      await within(article).findByText(/File removed/),
    ).toBeInTheDocument();
    expect(screen.getByRole("contentinfo")).toHaveTextContent("File removed");
    // Last loaded content stays visible while the file is gone.
    expect(
      within(article).getByRole("heading", { level: 1, name: "Version 2" }),
    ).toBeInTheDocument();

    // Recreating the file reloads it and clears the removed notice.
    await act(async () => {
      await changeHandler({ path: "/docs/guide.md", kind: "modified" });
    });

    expect(
      await within(article).findByRole("heading", {
        level: 1,
        name: "Version 3",
      }),
    ).toBeInTheDocument();
    expect(within(article).queryByText(/File removed/)).not.toBeInTheDocument();
    expect(screen.getByRole("contentinfo")).not.toHaveTextContent(
      "File removed",
    );
  });

  it("stops watching when autoRefresh is disabled in settings", async () => {
    backend.pickFile.mockResolvedValue("/docs/guide.md");
    backend.readDocument.mockResolvedValue(makeDocument());

    render(<App />);
    await screen.findByText("No recent files");

    fireEvent.click(screen.getByRole("button", { name: "Open file" }));
    await screen.findByRole("article", { name: "guide.md" });
    await waitFor(() =>
      expect(backend.watchFile).toHaveBeenCalledWith("/docs/guide.md"),
    );

    backend.unwatchFile.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    const dialog = await screen.findByRole("dialog", { name: "Settings" });
    fireEvent.click(
      within(dialog).getByRole("checkbox", {
        name: "Auto refresh when file changes",
      }),
    );

    await waitFor(() => expect(backend.unwatchFile).toHaveBeenCalled());
  });
});

describe("Search, outline, navigation, links and shortcuts", () => {
  it("renders outline headings, word/time stats, and jumps to headings on click", async () => {
    backend.pickFile.mockResolvedValue("/docs/outline.md");
    backend.readDocument.mockResolvedValue(
      makeDocument({
        path: "/docs/outline.md",
        name: "outline.md",
        content: "# Title\n\nSome sample words.\n\n## Details\n\nMore words here.",
      }),
    );

    render(<App />);
    await screen.findByText("No recent files");

    fireEvent.click(screen.getByRole("button", { name: "Open file" }));
    const article = await screen.findByRole("article", { name: "outline.md" });

    const outline = screen.getByRole("complementary", { name: "Outline" });
    expect(
      within(outline).getByRole("button", { name: "Title" }),
    ).toBeInTheDocument();
    const detailsBtn = within(outline).getByRole("button", { name: "Details" });

    const detailsHeading = within(article).getByRole("heading", {
      level: 2,
      name: "Details",
    });
    const scrollSpy = vi.fn();
    detailsHeading.scrollIntoView = scrollSpy;
    fireEvent.click(detailsBtn);
    expect(scrollSpy).toHaveBeenCalledTimes(1);
    expect(detailsBtn).toHaveAttribute("aria-current", "location");

    const status = screen.getByRole("contentinfo");
    expect(status).toHaveTextContent("8 words");
    expect(status).toHaveTextContent("1 min read");
  });

  it("highlights and steps through search matches and cleans up on Esc", async () => {
    backend.pickFile.mockResolvedValue("/docs/search.md");
    backend.readDocument.mockResolvedValue(
      makeDocument({
        path: "/docs/search.md",
        name: "search.md",
        content: "# Alpha\n\nFirst alpha match and second ALPHA match.",
      }),
    );

    render(<App />);
    await screen.findByText("No recent files");
    fireEvent.click(screen.getByRole("button", { name: "Open file" }));
    const article = await screen.findByRole("article", { name: "search.md" });

    fireEvent.keyDown(window, { key: "f", ctrlKey: true });
    const searchInput = await screen.findByRole("searchbox", {
      name: "Search in document",
    });
    fireEvent.change(searchInput, { target: { value: "alpha" } });

    expect(await screen.findByText("1 of 3")).toBeInTheDocument();
    const marks = article.querySelectorAll("mark[data-search-match='true']");
    expect(marks).toHaveLength(3);
    expect(marks[0]).toHaveAttribute("data-search-active", "true");

    fireEvent.keyDown(searchInput, { key: "Enter" });
    expect(screen.getByText("2 of 3")).toBeInTheDocument();
    expect(
      article.querySelectorAll("mark[data-search-match='true']")[1],
    ).toHaveAttribute("data-search-active", "true");

    fireEvent.keyDown(searchInput, { key: "Enter", shiftKey: true });
    expect(screen.getByText("1 of 3")).toBeInTheDocument();

    fireEvent.keyDown(searchInput, { key: "Escape" });
    expect(
      screen.queryByRole("searchbox", { name: "Search in document" }),
    ).not.toBeInTheDocument();
    expect(article.querySelectorAll("mark[data-search-match='true']")).toHaveLength(
      0,
    );
  });

  it("opens local Markdown links and navigates back and forward in history", async () => {
    backend.pickFile.mockResolvedValue("/docs/one.md");
    backend.readDocument.mockImplementation(async (path) => {
      if (path === "/docs/one.md") {
        return makeDocument({
          path: "/docs/one.md",
          name: "one.md",
          content: "# One\n\n[Go two](./two.md)",
        });
      }
      return makeDocument({
        path: "/docs/two.md",
        name: "two.md",
        content: "# Two\n\nSecond document.",
      });
    });

    render(<App />);
    await screen.findByText("No recent files");
    fireEvent.click(screen.getByRole("button", { name: "Open file" }));

    const oneArticle = await screen.findByRole("article", { name: "one.md" });
    const backBtn = screen.getByRole("button", { name: "Back" });
    const forwardBtn = screen.getByRole("button", { name: "Forward" });
    expect(backBtn).toBeDisabled();
    expect(forwardBtn).toBeDisabled();

    fireEvent.click(within(oneArticle).getByRole("link", { name: "Go two" }));
    await screen.findByRole("article", { name: "two.md" });
    expect(backBtn).toBeEnabled();
    expect(forwardBtn).toBeDisabled();

    fireEvent.click(backBtn);
    await screen.findByRole("article", { name: "one.md" });
    expect(backBtn).toBeDisabled();
    expect(forwardBtn).toBeEnabled();

    fireEvent.click(forwardBtn);
    await screen.findByRole("article", { name: "two.md" });
    expect(backBtn).toBeEnabled();
    expect(forwardBtn).toBeDisabled();
  });

  it("handles keyboard shortcuts for file/folder pickers, sidebar, themes, settings, zoom and fullscreen", async () => {
    render(<App />);
    await screen.findByText("No recent files");

    fireEvent.keyDown(window, { key: "o", ctrlKey: true });
    expect(backend.pickFile).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: "O", ctrlKey: true, shiftKey: true });
    expect(backend.pickFolder).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: "b", ctrlKey: true });
    expect(
      screen.queryByRole("complementary", { name: "Files" }),
    ).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: "T", ctrlKey: true, shiftKey: true });
    expect(document.documentElement.getAttribute("data-theme")).toBe(
      "vercel-mono",
    );

    fireEvent.keyDown(window, { key: "=", ctrlKey: true });
    expect(screen.getByRole("contentinfo")).toHaveTextContent("110%");
    fireEvent.keyDown(window, { key: "-", ctrlKey: true });
    expect(screen.getByRole("contentinfo")).toHaveTextContent("100%");
    fireEvent.keyDown(window, { key: "=", ctrlKey: true });
    fireEvent.keyDown(window, { key: "0", ctrlKey: true });
    expect(screen.getByRole("contentinfo")).toHaveTextContent("100%");

    fireEvent.keyDown(window, { key: ",", ctrlKey: true });
    expect(
      await screen.findByRole("dialog", { name: "Settings" }),
    ).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(
      screen.queryByRole("dialog", { name: "Settings" }),
    ).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: "F11" });
    expect(backend.toggleFullscreen).toHaveBeenCalledTimes(1);
  });
});

describe("Callouts, wikilinks and math error isolation", () => {
  it("renders callouts, opens wikilinks through ReadDocument, and isolates invalid math", async () => {
    backend.pickFile.mockResolvedValue("/docs/index.md");
    backend.readDocument.mockImplementation(async (path) => {
      if (path === "/docs/index.md") {
        return makeDocument({
          path: "/docs/index.md",
          name: "index.md",
          content: [
            "> [!TIP] Helpful tip",
            "> Use [[Target|Target Page]].",
            "",
            "Broken math $\\badcmd{$ and ok text.",
          ].join("\n"),
        });
      }
      return makeDocument({
        path: "/docs/Target.md",
        name: "Target.md",
        content: "# Target Heading\n\nReached via wikilink.",
      });
    });

    render(<App />);
    await screen.findByText("No recent files");
    fireEvent.click(screen.getByRole("button", { name: "Open file" }));

    const article = await screen.findByRole("article", { name: "index.md" });
    const callout = article.querySelector('[data-callout="tip"]');
    expect(callout).not.toBeNull();
    expect(callout).toHaveTextContent("Helpful tip");
    expect(article).toHaveTextContent("and ok text.");
    await waitFor(() =>
      expect(article.querySelector('[data-math-error="true"]')).not.toBeNull(),
    );

    fireEvent.click(within(article).getByRole("link", { name: "Target Page" }));
    const targetArticle = await screen.findByRole("article", {
      name: "Target.md",
    });
    expect(
      within(targetArticle).getByRole("heading", {
        level: 1,
        name: "Target Heading",
      }),
    ).toBeInTheDocument();
    expect(backend.readDocument).toHaveBeenCalledWith("/docs/Target.md");
  }, 15000);
});
