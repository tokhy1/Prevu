import { beforeEach, describe, expect, it, vi } from "vitest";

const { onMock, serviceMock } = vi.hoisted(() => ({
  onMock: vi.fn(),
  serviceMock: {
    PickFile: vi.fn(),
    PickFolder: vi.fn(),
    ReadDocument: vi.fn(),
    ListDir: vi.fn(),
    RecentFiles: vi.fn(),
  },
}));

vi.mock("@wailsio/runtime", () => ({
  Events: { On: onMock },
}));

vi.mock("../../bindings/prevu/internal/documents/index.js", () => ({
  Service: serviceMock,
}));

vi.mock("../../bindings/events/index.js", () => ({
  FileOpened: "file-opened",
}));

import {
  BackendError,
  ERROR_CODES,
  listDir,
  onFileOpened,
  pickFile,
  pickFolder,
  readDocument,
  recentFiles,
} from "./backend.js";

class Document {
  constructor(source) {
    Object.assign(this, source);
  }
}

class Entry {
  constructor(source) {
    Object.assign(this, source);
  }
}

beforeEach(() => {
  onMock.mockReset();
  for (const fn of Object.values(serviceMock)) {
    fn.mockReset();
  }
});

describe("backend calls", () => {
  it("returns picked paths and treats a non-string result as cancelled", async () => {
    serviceMock.PickFile.mockResolvedValueOnce("/docs/a.md").mockResolvedValueOnce(undefined);
    serviceMock.PickFolder.mockResolvedValueOnce("/docs").mockResolvedValueOnce("");

    await expect(pickFile()).resolves.toBe("/docs/a.md");
    await expect(pickFile()).resolves.toBe("");
    await expect(pickFolder()).resolves.toBe("/docs");
    await expect(pickFolder()).resolves.toBe("");
  });

  it("maps a document to a plain object with safe defaults", async () => {
    serviceMock.ReadDocument.mockResolvedValueOnce(
      new Document({
        path: "/docs/a.md",
        name: "a.md",
        folder: "/docs",
        folderName: "docs",
        content: "# A",
        modified: "2027-01-01T00:00:00Z",
        size: 3,
      }),
    );

    await expect(readDocument("/docs/a.md")).resolves.toEqual({
      path: "/docs/a.md",
      name: "a.md",
      folder: "/docs",
      folderName: "docs",
      content: "# A",
      modified: "2027-01-01T00:00:00Z",
      size: 3,
    });
    expect(serviceMock.ReadDocument).toHaveBeenCalledWith("/docs/a.md");

    // Bindings generated with `-time-type=Date` return a Date object.
    serviceMock.ReadDocument.mockResolvedValueOnce(
      new Document({
        path: "/docs/b.md",
        name: "b.md",
        modified: new Date("2027-01-02T03:04:05.000Z"),
      }),
    );
    await expect(readDocument("/docs/b.md")).resolves.toMatchObject({
      path: "/docs/b.md",
      modified: "2027-01-02T03:04:05.000Z",
    });

    serviceMock.ReadDocument.mockResolvedValueOnce({});
    await expect(readDocument(undefined)).resolves.toEqual({
      path: "",
      name: "",
      folder: "",
      folderName: "",
      content: "",
      modified: "",
      size: 0,
    });
    expect(serviceMock.ReadDocument).toHaveBeenLastCalledWith("");
  });

  it("maps folder entries and recent files to plain arrays", async () => {
    serviceMock.ListDir.mockResolvedValueOnce([
      new Entry({ name: "Sub", path: "/docs/Sub", isDir: true }),
      new Entry({ name: "a.md", path: "/docs/a.md", isDir: false }),
    ]);
    await expect(listDir("/docs")).resolves.toEqual([
      { name: "Sub", path: "/docs/Sub", isDir: true },
      { name: "a.md", path: "/docs/a.md", isDir: false },
    ]);

    serviceMock.ListDir.mockResolvedValueOnce(null);
    await expect(listDir("/docs")).resolves.toEqual([]);

    serviceMock.RecentFiles.mockResolvedValueOnce([
      { path: "/docs/a.md", name: "a.md", folder: "/docs" },
    ]);
    await expect(recentFiles()).resolves.toEqual([
      { path: "/docs/a.md", name: "a.md", folder: "/docs" },
    ]);

    serviceMock.RecentFiles.mockResolvedValueOnce(undefined);
    await expect(recentFiles()).resolves.toEqual([]);
  });

  it("normalises errors from the Wails cause, whether object or JSON string", async () => {
    const cases = [
      {
        name: "object cause",
        error: { cause: { code: "DENIED", message: "Not allowed." } },
        code: "DENIED",
        message: "Not allowed.",
      },
      {
        name: "JSON string cause",
        error: { cause: JSON.stringify({ code: "TOO_LARGE", message: "Too big." }) },
        code: "TOO_LARGE",
        message: "Too big.",
      },
      {
        name: "unknown code becomes IO",
        error: { cause: { code: "SOMETHING_NEW", message: "Hm." } },
        code: "IO",
        message: "Hm.",
      },
      {
        name: "falls back to the runtime message",
        error: { message: "network down", cause: "not json" },
        code: "IO",
        message: "network down",
      },
      {
        name: "empty failure uses the fallback message",
        error: {},
        code: "IO",
        message: "Something went wrong.",
      },
    ];

    for (const tc of cases) {
      serviceMock.PickFile.mockRejectedValueOnce(tc.error);
      const caught = await pickFile().catch((error) => error);
      expect(caught, tc.name).toBeInstanceOf(BackendError);
      expect(caught.code, tc.name).toBe(tc.code);
      expect(caught.message, tc.name).toBe(tc.message);
      expect(ERROR_CODES[tc.code] || tc.code === "IO", tc.name).toBeTruthy();
    }
  });

  it("normalises errors from listDir, readDocument and recentFiles", async () => {
    serviceMock.ListDir.mockRejectedValueOnce({ cause: { code: "DENIED", message: "No." } });
    serviceMock.ReadDocument.mockRejectedValueOnce({ cause: { code: "NOT_FOUND", message: "Gone." } });
    serviceMock.RecentFiles.mockRejectedValueOnce({ cause: { code: "NOT_UTF8", message: "Bad." } });

    await expect(listDir("/x")).rejects.toMatchObject({ code: "DENIED", message: "No." });
    await expect(readDocument("/x")).rejects.toMatchObject({ code: "NOT_FOUND", message: "Gone." });
    await expect(recentFiles()).rejects.toMatchObject({ code: "NOT_UTF8", message: "Bad." });
  });
});

describe("file-opened events", () => {
  it("subscribes to file-opened and passes paths and errors to the handler", () => {
    const unsubscribe = vi.fn();
    onMock.mockReturnValue(unsubscribe);
    const handler = vi.fn();

    const off = onFileOpened(handler);
    expect(off).toBe(unsubscribe);
    expect(onMock).toHaveBeenCalledWith("file-opened", expect.any(Function));

    const listener = onMock.mock.calls[0][1];
    listener({ data: { path: "/drop/a.md" } });
    expect(handler).toHaveBeenLastCalledWith({ path: "/drop/a.md" });

    listener({ data: { error: { code: "DENIED", message: "Nope." } } });
    expect(handler).toHaveBeenLastCalledWith({
      error: { code: "DENIED", message: "Nope." },
    });

    listener({ data: { error: { code: "WEIRD", message: "" } } });
    expect(handler).toHaveBeenLastCalledWith({
      error: { code: "IO", message: "Something went wrong." },
    });

    handler.mockClear();
    listener({ data: {} });
    listener({ data: null });
    expect(handler).not.toHaveBeenCalled();
  });

  it("ignores a missing handler", () => {
    const off = onFileOpened(null);
    expect(typeof off).toBe("function");
    expect(onMock).not.toHaveBeenCalled();
    expect(() => off()).not.toThrow();
  });
});
