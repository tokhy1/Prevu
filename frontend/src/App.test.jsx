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

vi.mock("./services/backend.js", () => ({
  pickFile: vi.fn(),
  pickFolder: vi.fn(),
  readDocument: vi.fn(),
  listDir: vi.fn(),
  recentFiles: vi.fn(),
  onFileOpened: vi.fn(),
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

beforeEach(() => {
  vi.clearAllMocks();
  dropHandler = null;
  backend.pickFile.mockResolvedValue("");
  backend.pickFolder.mockResolvedValue("");
  backend.readDocument.mockReset();
  backend.listDir.mockReset().mockResolvedValue([]);
  backend.recentFiles.mockReset().mockResolvedValue([]);
  backend.onFileOpened.mockReset().mockImplementation((handler) => {
    dropHandler = handler;
    return () => {
      if (dropHandler === handler) {
        dropHandler = null;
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

    expect(
      await screen.findByRole("article", { name: "guide.md" }),
    ).toHaveTextContent("# Guide");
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
    expect(article).toHaveTextContent("# Guide");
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
    expect(article).toHaveTextContent("# Good");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("contentinfo")).toHaveTextContent("good.md");
  });

  it("renders document content as plain text with dir auto even when it looks like HTML", async () => {
    const content = "# مرحبا بالعالم\n\n<script>alert('x')</script>\nنص عربي 😀";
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
    expect(article).toHaveTextContent("مرحبا بالعالم");
    expect(article).toHaveTextContent("<script>alert('x')</script>");
    expect(container.querySelector("script")).toBeNull();

    const contentNode = article.firstElementChild;
    expect(contentNode).toHaveAttribute("dir", "auto");
    expect(contentNode.textContent).toBe(content);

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
    expect(article).toHaveTextContent("# B");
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
    expect(
      await screen.findByRole("article", { name: "note.md" }),
    ).toHaveTextContent("# Dropped");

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
