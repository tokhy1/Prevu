import { describe, expect, it } from "vitest";
import {
  addRoot,
  ancestorFolders,
  appReducer,
  createInitialState,
  folderDisplayName,
  isSamePath,
  isWithinPath,
  revealFolder,
  toErrorInfo,
} from "./appReducer.js";

function makeDocument(overrides = {}) {
  return {
    path: "/docs/guide.md",
    name: "guide.md",
    folder: "/docs",
    folderName: "docs",
    content: "# Guide",
    modified: "2027-01-01T00:00:00Z",
    size: 7,
    ...overrides,
  };
}

describe("toErrorInfo", () => {
  it("keeps a coded error's code and message", () => {
    const error = Object.assign(new Error("Not allowed."), { code: "DENIED" });
    expect(toErrorInfo(error)).toEqual({ code: "DENIED", message: "Not allowed." });
  });

  it("falls back to IO and a readable message", () => {
    expect(toErrorInfo(new Error("boom"))).toEqual({ code: "IO", message: "boom" });
    expect(toErrorInfo({ code: "NOT_FOUND", message: "  " })).toEqual({
      code: "NOT_FOUND",
      message: "Something went wrong.",
    });
    expect(toErrorInfo(undefined)).toEqual({
      code: "IO",
      message: "Something went wrong.",
    });
  });
});

describe("path helpers", () => {
  it("compares paths the way the platform does", () => {
    expect(isSamePath("/docs/a.md", "/docs/a.md")).toBe(true);
    expect(isSamePath("/Docs/a.md", "/docs/a.md")).toBe(false);
    expect(isSamePath("C:\\Docs\\a.md", "c:/docs/A.MD")).toBe(true);
    expect(isSamePath("\\\\server\\share\\a.md", "//SERVER/share/a.md")).toBe(true);
  });

  it("detects containment without sibling prefix mistakes", () => {
    expect(isWithinPath("/docs", "/docs")).toBe(true);
    expect(isWithinPath("/docs", "/docs/sub/a.md")).toBe(true);
    expect(isWithinPath("/docs", "/docs2/a.md")).toBe(false);
    expect(isWithinPath("/docs", "/etc/passwd")).toBe(false);
    expect(isWithinPath("/", "/anything")).toBe(true);
    expect(isWithinPath("C:\\Docs", "c:/docs/sub/a.md")).toBe(true);
    expect(isWithinPath("C:\\Docs", "C:\\Docs2\\a.md")).toBe(false);
    expect(isWithinPath("", "/docs")).toBe(false);
  });

  it("adds roots without nesting duplicates", () => {
    expect(addRoot([], "/docs")).toEqual(["/docs"]);
    expect(addRoot(["/docs"], "/docs")).toEqual(["/docs"]);
    expect(addRoot(["/docs"], "/docs/sub")).toEqual(["/docs"]);
    expect(addRoot(["/docs", "/notes"], "/docs/sub")).toEqual(["/docs", "/notes"]);
    expect(addRoot(["/docs", "/docs/sub", "/notes"], "/docs")).toEqual([
      "/docs",
      "/notes",
    ]);
    expect(addRoot(["/docs"], "/")).toEqual(["/"]);
    expect(addRoot(["/docs"], "")).toEqual(["/docs"]);
  });

  it("computes ancestor folders with the root's separator", () => {
    expect(ancestorFolders("/docs", "/docs/a/b")).toEqual(["/docs/a", "/docs/a/b"]);
    expect(ancestorFolders("/", "/home/me")).toEqual(["/home", "/home/me"]);
    expect(ancestorFolders("C:\\Docs", "C:\\Docs\\Sub\\Deep")).toEqual([
      "C:\\Docs\\Sub",
      "C:\\Docs\\Sub\\Deep",
    ]);
    expect(ancestorFolders("C:\\", "C:\\Users\\Me")).toEqual([
      "C:\\Users",
      "C:\\Users\\Me",
    ]);
    expect(ancestorFolders("/docs", "/docs")).toEqual([]);
    expect(ancestorFolders("/docs", "/docs2/a")).toEqual([]);
    expect(ancestorFolders("C:\\Docs", "c:/docs/Sub")).toEqual(["C:\\Docs\\Sub"]);
  });

  it("reveals a folder inside an existing root or adds a new root", () => {
    const start = { folders: [], expanded: {} };
    const first = revealFolder(start, "/docs");
    expect(first.folders).toEqual(["/docs"]);
    expect(first.expanded).toEqual({ "/docs": "/docs" });

    const deeper = revealFolder(first, "/docs/sub/deep");
    expect(deeper.folders).toEqual(["/docs"]);
    expect(deeper.expanded).toEqual({
      "/docs": "/docs",
      "/docs/sub": "/docs/sub",
      "/docs/sub/deep": "/docs/sub/deep",
    });

    const separate = revealFolder(deeper, "/notes");
    expect(separate.folders).toEqual(["/docs", "/notes"]);
    expect(separate.expanded).toEqual({
      "/docs": "/docs",
      "/docs/sub": "/docs/sub",
      "/docs/sub/deep": "/docs/sub/deep",
      "/notes": "/notes",
    });
    expect(revealFolder(start, "")).toEqual({ folders: [], expanded: {} });
  });

  it("derives a display name for root folders", () => {
    expect(folderDisplayName("/docs/notes")).toBe("notes");
    expect(folderDisplayName("/")).toBe("/");
    expect(folderDisplayName("C:\\Users\\me")).toBe("me");
    expect(folderDisplayName("C:\\")).toBe("C:\\");
    expect(folderDisplayName("\\\\server\\share")).toBe("share");
  });
});

describe("appReducer", () => {
  it("starts empty and waiting for recent files", () => {
    const state = createInitialState();
    expect(state.document).toBeNull();
    expect(state.loadingDocument).toBe(false);
    expect(state.error).toBeNull();
    expect(state.folders).toEqual([]);
    expect(state.expanded).toEqual({});
    expect(state.listings).toEqual({});
    expect(state.recents).toEqual([]);
    expect(state.recentsLoaded).toBe(false);
  });

  it("ignores stale document responses", () => {
    let state = createInitialState();
    state = appReducer(state, { type: "document/openStarted", requestId: 1 });
    state = appReducer(state, { type: "document/openStarted", requestId: 2 });
    expect(state.loadingDocument).toBe(true);

    const stale = appReducer(state, {
      type: "document/opened",
      requestId: 1,
      document: makeDocument({ path: "/docs/old.md", name: "old.md" }),
    });
    expect(stale).toBe(state);

    const staleFailure = appReducer(state, {
      type: "document/openFailed",
      requestId: 1,
      error: { code: "DENIED", message: "No." },
    });
    expect(staleFailure).toBe(state);

    const latest = appReducer(state, {
      type: "document/opened",
      requestId: 2,
      document: makeDocument(),
    });
    expect(latest.loadingDocument).toBe(false);
    expect(latest.document.name).toBe("guide.md");
    expect(latest.error).toBeNull();
    expect(latest.folders).toEqual(["/docs"]);
    expect(latest.expanded).toEqual({ "/docs": "/docs" });

    const failed = appReducer(
      appReducer(state, { type: "document/openStarted", requestId: 3 }),
      {
        type: "document/openFailed",
        requestId: 3,
        error: { code: "NOT_UTF8", message: "Bad text." },
      },
    );
    expect(failed.loadingDocument).toBe(false);
    expect(failed.document).toBeNull();
    expect(failed.error).toEqual({ code: "NOT_UTF8", message: "Bad text." });
  });

  it("clears a failed document error on the next successful open", () => {
    let state = createInitialState();
    state = appReducer(state, { type: "document/openStarted", requestId: 1 });
    state = appReducer(state, {
      type: "document/openFailed",
      requestId: 1,
      error: { code: "IO", message: "boom" },
    });
    state = appReducer(state, { type: "document/openStarted", requestId: 2 });
    expect(state.error).toBeNull();
    state = appReducer(state, {
      type: "document/opened",
      requestId: 2,
      document: makeDocument({ path: "/docs/sub/guide.md", folder: "/docs/sub" }),
    });
    expect(state.folders).toEqual(["/docs/sub"]);
    expect(state.expanded).toEqual({ "/docs/sub": "/docs/sub" });
  });

  it("adds and toggles folders", () => {
    let state = createInitialState();
    state = appReducer(state, { type: "folder/rootAdded", path: "" });
    expect(state.folders).toEqual([]);

    state = appReducer(state, { type: "folder/rootAdded", path: "/docs" });
    expect(state.folders).toEqual(["/docs"]);
    expect(state.expanded).toEqual({ "/docs": "/docs" });

    state = appReducer(state, { type: "folder/toggled", path: "/docs" });
    expect(state.expanded).toEqual({});

    state = appReducer(state, { type: "folder/toggled", path: "/docs" });
    expect(state.expanded).toEqual({ "/docs": "/docs" });

    state = appReducer(state, {
      type: "folder/listFailed",
      path: "/docs",
      error: { code: "IO", message: "Could not read." },
    });
    expect(state.listings["/docs"].status).toBe("error");

    // Re-opening a failed folder clears the error so it can be fetched again.
    state = appReducer(state, { type: "folder/toggled", path: "/docs" });
    state = appReducer(state, { type: "folder/toggled", path: "/docs" });
    expect(state.listings["/docs"]).toBeUndefined();

    state = appReducer(state, { type: "folder/listLoaded", path: "/docs", entries: [] });
    expect(state.listings["/docs"]).toEqual({
      status: "loaded",
      entries: [],
      error: null,
    });

    state = appReducer(state, { type: "folder/retry", path: "/docs" });
    expect(state.listings["/docs"]).toBeUndefined();
    const unchanged = appReducer(state, { type: "folder/retry", path: "/docs" });
    expect(unchanged).toBe(state);
  });

  it("keeps at most ten recent files", () => {
    let state = createInitialState();
    const recents = Array.from({ length: 12 }, (_, index) => ({
      path: `/docs/f${index}.md`,
      name: `f${index}.md`,
      folder: "/docs",
    }));
    state = appReducer(state, { type: "recents/loaded", recents });
    expect(state.recents).toHaveLength(10);
    expect(state.recentsLoaded).toBe(true);
    expect(state.recentsError).toBeNull();

    state = appReducer(state, {
      type: "recents/failed",
      error: { code: "IO", message: "Config unreadable." },
    });
    expect(state.recents).toHaveLength(10);
    expect(state.recentsError).toEqual({ code: "IO", message: "Config unreadable." });
  });

  it("sets and clears the banner error", () => {
    let state = createInitialState();
    state = appReducer(state, {
      type: "error/set",
      error: { code: "DENIED", message: "Nope." },
    });
    expect(state.error).toEqual({ code: "DENIED", message: "Nope." });
    const cleared = appReducer(state, { type: "error/cleared" });
    expect(cleared.error).toBeNull();
    expect(appReducer(cleared, { type: "error/cleared" })).toBe(cleared);
  });

  it("handles live refresh updates and file removal state", () => {
    let state = createInitialState();
    state = appReducer(state, { type: "document/openStarted", requestId: 1 });
    state = appReducer(state, {
      type: "document/opened",
      requestId: 1,
      document: makeDocument({ content: "# V1" }),
    });
    expect(state.fileStatus).toBeNull();

    // Events for another file do not alter the open document.
    const untouched = appReducer(state, {
      type: "document/removed",
      path: "/docs/other.md",
    });
    expect(untouched).toBe(state);

    const removed = appReducer(state, {
      type: "document/removed",
      path: "/docs/guide.md",
    });
    expect(removed.fileStatus).toBe("removed");
    expect(removed.document.content).toBe("# V1");

    const refreshed = appReducer(removed, {
      type: "document/refreshed",
      document: makeDocument({ content: "# V2" }),
    });
    expect(refreshed.fileStatus).toBeNull();
    expect(refreshed.document.content).toBe("# V2");
  });

  it("tracks back/forward history, search state, link confirmation and active heading", () => {
    let state = createInitialState();

    state = appReducer(state, { type: "document/openStarted", requestId: 1 });
    state = appReducer(state, {
      type: "document/opened",
      requestId: 1,
      document: makeDocument({ path: "/docs/a.md", name: "a.md" }),
    });
    state = appReducer(state, { type: "document/openStarted", requestId: 2 });
    state = appReducer(state, {
      type: "document/opened",
      requestId: 2,
      document: makeDocument({ path: "/docs/b.md", name: "b.md" }),
    });
    // Opening the same document again does not add a duplicate history entry.
    state = appReducer(state, { type: "document/openStarted", requestId: 3 });
    state = appReducer(state, {
      type: "document/opened",
      requestId: 3,
      document: makeDocument({ path: "/docs/b.md", name: "b.md" }),
    });
    expect(state.history).toEqual(["/docs/a.md", "/docs/b.md"]);
    expect(state.historyIndex).toBe(1);

    // Navigating back preserves forward stack until a new normal open happens.
    state = appReducer(state, { type: "document/openStarted", requestId: 4 });
    state = appReducer(state, {
      type: "document/opened",
      requestId: 4,
      document: makeDocument({ path: "/docs/a.md", name: "a.md" }),
      historyIndex: 0,
    });
    expect(state.history).toEqual(["/docs/a.md", "/docs/b.md"]);
    expect(state.historyIndex).toBe(0);

    state = appReducer(state, { type: "document/openStarted", requestId: 5 });
    state = appReducer(state, {
      type: "document/opened",
      requestId: 5,
      document: makeDocument({ path: "/docs/c.md", name: "c.md" }),
    });
    expect(state.history).toEqual(["/docs/a.md", "/docs/c.md"]);
    expect(state.historyIndex).toBe(1);

    state = appReducer(state, { type: "search/toggled", open: true });
    state = appReducer(state, { type: "search/queryChanged", query: "hello" });
    expect(state.searchOpen).toBe(true);
    expect(state.searchQuery).toBe("hello");
    state = appReducer(state, { type: "search/toggled", open: false });
    expect(state.searchOpen).toBe(false);
    expect(state.searchQuery).toBe("");

    state = appReducer(state, {
      type: "link/confirmRequested",
      url: "https://example.com",
    });
    expect(state.pendingExternalUrl).toBe("https://example.com");
    state = appReducer(state, { type: "link/confirmCleared" });
    expect(state.pendingExternalUrl).toBeNull();

    state = appReducer(state, { type: "outline/activeChanged", id: "intro" });
    expect(state.activeHeadingId).toBe("intro");
  });
});
