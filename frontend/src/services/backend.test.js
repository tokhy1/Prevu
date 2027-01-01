import { beforeEach, describe, expect, it, vi } from "vitest";

const { onMock, openUrlMock, toggleFullscreenMock, documentsServiceMock, settingsServiceMock } = vi.hoisted(
  () => ({
    onMock: vi.fn(),
    openUrlMock: vi.fn(),
    toggleFullscreenMock: vi.fn(),
    documentsServiceMock: {
      PickFile: vi.fn(),
      PickFolder: vi.fn(),
      ReadDocument: vi.fn(),
      ListDir: vi.fn(),
      RecentFiles: vi.fn(),
      Watch: vi.fn(),
      Unwatch: vi.fn(),
    },
    settingsServiceMock: {
      GetSettings: vi.fn(),
      SaveSettings: vi.fn(),
      ResetSettings: vi.fn(),
    },
  }),
);

vi.mock("@wailsio/runtime", () => ({
  Browser: { OpenURL: openUrlMock },
  Events: { On: onMock },
  Window: { ToggleFullscreen: toggleFullscreenMock },
}));

vi.mock("../../bindings/prevu/internal/documents/index.js", () => ({
  Service: documentsServiceMock,
}));

vi.mock("../../bindings/prevu/internal/settings/index.js", () => ({
  Service: settingsServiceMock,
}));

vi.mock("../../bindings/events/index.js", () => ({
  FileChanged: "file-changed",
  FileOpened: "file-opened",
}));

import {
  BackendError,
  ERROR_CODES,
  getSettings,
  listDir,
  onFileChanged,
  onFileOpened,
  openExternalUrl,
  pickFile,
  pickFolder,
  readDocument,
  recentFiles,
  resetSettings,
  saveSettings,
  toggleFullscreen,
  unwatchFile,
  watchFile,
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
  openUrlMock.mockReset();
  toggleFullscreenMock.mockReset();
  for (const fn of Object.values(documentsServiceMock)) {
    fn.mockReset();
  }
  for (const fn of Object.values(settingsServiceMock)) {
    fn.mockReset();
  }
});

describe("backend calls", () => {
  it("returns picked paths and treats a non-string result as cancelled", async () => {
    documentsServiceMock.PickFile.mockResolvedValueOnce("/docs/a.md").mockResolvedValueOnce(undefined);
    documentsServiceMock.PickFolder.mockResolvedValueOnce("/docs").mockResolvedValueOnce("");

    await expect(pickFile()).resolves.toBe("/docs/a.md");
    await expect(pickFile()).resolves.toBe("");
    await expect(pickFolder()).resolves.toBe("/docs");
    await expect(pickFolder()).resolves.toBe("");
  });

  it("maps a document to a plain object with safe defaults", async () => {
    documentsServiceMock.ReadDocument.mockResolvedValueOnce(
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
    expect(documentsServiceMock.ReadDocument).toHaveBeenCalledWith("/docs/a.md");

    // Bindings generated with `-time-type=Date` return a Date object.
    documentsServiceMock.ReadDocument.mockResolvedValueOnce(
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

    documentsServiceMock.ReadDocument.mockResolvedValueOnce({});
    await expect(readDocument(undefined)).resolves.toEqual({
      path: "",
      name: "",
      folder: "",
      folderName: "",
      content: "",
      modified: "",
      size: 0,
    });
    expect(documentsServiceMock.ReadDocument).toHaveBeenLastCalledWith("");
  });

  it("maps folder entries and recent files to plain arrays", async () => {
    documentsServiceMock.ListDir.mockResolvedValueOnce([
      new Entry({ name: "Sub", path: "/docs/Sub", isDir: true }),
      new Entry({ name: "a.md", path: "/docs/a.md", isDir: false }),
    ]);
    await expect(listDir("/docs")).resolves.toEqual([
      { name: "Sub", path: "/docs/Sub", isDir: true },
      { name: "a.md", path: "/docs/a.md", isDir: false },
    ]);

    documentsServiceMock.ListDir.mockResolvedValueOnce(null);
    await expect(listDir("/docs")).resolves.toEqual([]);

    documentsServiceMock.RecentFiles.mockResolvedValueOnce([
      { path: "/docs/a.md", name: "a.md", folder: "/docs" },
    ]);
    await expect(recentFiles()).resolves.toEqual([
      { path: "/docs/a.md", name: "a.md", folder: "/docs" },
    ]);

    documentsServiceMock.RecentFiles.mockResolvedValueOnce(undefined);
    await expect(recentFiles()).resolves.toEqual([]);
  });

  it("gets, saves and resets settings with normalized defaults", async () => {
    settingsServiceMock.GetSettings.mockResolvedValueOnce({
      theme: "nord",
      fontSize: 17,
      sidebarOpen: false,
    });
    await expect(getSettings()).resolves.toMatchObject({
      theme: "nord",
      fontSize: 17,
      sidebarOpen: false,
      outlineOpen: true,
      zoom: 100,
    });

    const input = { theme: "sepia", zoom: 110 };
    settingsServiceMock.SaveSettings.mockResolvedValueOnce({
      theme: "sepia",
      zoom: 110,
    });
    await expect(saveSettings(input)).resolves.toMatchObject({
      theme: "sepia",
      zoom: 110,
    });
    expect(settingsServiceMock.SaveSettings).toHaveBeenCalledWith(input);

    settingsServiceMock.ResetSettings.mockResolvedValueOnce({});
    await expect(resetSettings()).resolves.toMatchObject({
      theme: "system",
      font: "sans",
      fontSize: 15,
      zoom: 100,
    });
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
      documentsServiceMock.PickFile.mockRejectedValueOnce(tc.error);
      const caught = await pickFile().catch((error) => error);
      expect(caught, tc.name).toBeInstanceOf(BackendError);
      expect(caught.code, tc.name).toBe(tc.code);
      expect(caught.message, tc.name).toBe(tc.message);
      expect(ERROR_CODES[tc.code] || tc.code === "IO", tc.name).toBeTruthy();
    }
  });

  it("normalises errors from listDir, readDocument, recentFiles and saveSettings", async () => {
    documentsServiceMock.ListDir.mockRejectedValueOnce({ cause: { code: "DENIED", message: "No." } });
    documentsServiceMock.ReadDocument.mockRejectedValueOnce({ cause: { code: "NOT_FOUND", message: "Gone." } });
    documentsServiceMock.RecentFiles.mockRejectedValueOnce({ cause: { code: "NOT_UTF8", message: "Bad." } });
    settingsServiceMock.SaveSettings.mockRejectedValueOnce({ cause: { code: "IO", message: "Write failed." } });

    await expect(listDir("/x")).rejects.toMatchObject({ code: "DENIED", message: "No." });
    await expect(readDocument("/x")).rejects.toMatchObject({ code: "NOT_FOUND", message: "Gone." });
    await expect(recentFiles()).rejects.toMatchObject({ code: "NOT_UTF8", message: "Bad." });
    await expect(saveSettings({})).rejects.toMatchObject({ code: "IO", message: "Write failed." });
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

describe("live refresh watch and file-changed events", () => {
  it("starts and stops watching via Go service bindings", async () => {
    documentsServiceMock.Watch.mockResolvedValueOnce(undefined);
    documentsServiceMock.Unwatch.mockResolvedValueOnce(undefined);

    await expect(watchFile("/docs/a.md")).resolves.toBeUndefined();
    expect(documentsServiceMock.Watch).toHaveBeenCalledWith("/docs/a.md");

    await expect(unwatchFile()).resolves.toBeUndefined();
    expect(documentsServiceMock.Unwatch).toHaveBeenCalledTimes(1);

    documentsServiceMock.Watch.mockRejectedValueOnce({
      cause: { code: "DENIED", message: "Not allowed." },
    });
    await expect(watchFile("/secret/a.md")).rejects.toMatchObject({
      code: "DENIED",
      message: "Not allowed.",
    });
  });

  it("subscribes to file-changed and forwards modified/removed events", () => {
    const unsubscribe = vi.fn();
    onMock.mockReturnValue(unsubscribe);
    const handler = vi.fn();

    const off = onFileChanged(handler);
    expect(off).toBe(unsubscribe);
    expect(onMock).toHaveBeenCalledWith("file-changed", expect.any(Function));

    const listener = onMock.mock.calls[0][1];
    listener({ data: { path: "/docs/a.md", kind: "modified" } });
    expect(handler).toHaveBeenLastCalledWith({
      path: "/docs/a.md",
      kind: "modified",
    });

    listener({ data: { path: "/docs/a.md", kind: "removed" } });
    expect(handler).toHaveBeenLastCalledWith({
      path: "/docs/a.md",
      kind: "removed",
    });

    handler.mockClear();
    listener({ data: { path: "/docs/a.md", kind: "other" } });
    listener({ data: null });
    expect(handler).not.toHaveBeenCalled();
  });
});

describe("external links and window controls", () => {
  it("opens only http, https, and mailto URLs in the OS browser", async () => {
    openUrlMock.mockResolvedValue(undefined);

    await expect(openExternalUrl("https://example.com")).resolves.toBeUndefined();
    await expect(openExternalUrl("http://example.com/a")).resolves.toBeUndefined();
    await expect(openExternalUrl("mailto:hi@example.com")).resolves.toBeUndefined();
    expect(openUrlMock).toHaveBeenCalledTimes(3);

    await expect(openExternalUrl("javascript:alert(1)")).rejects.toMatchObject({
      code: "DENIED",
    });
    await expect(openExternalUrl("file:///C:/Windows/win.ini")).rejects.toMatchObject({
      code: "DENIED",
    });
    await expect(openExternalUrl("")).rejects.toMatchObject({
      code: "DENIED",
    });
    expect(openUrlMock).toHaveBeenCalledTimes(3);
  });

  it("toggles window fullscreen via Wails runtime", async () => {
    toggleFullscreenMock.mockResolvedValueOnce(undefined);
    await expect(toggleFullscreen()).resolves.toBeUndefined();
    expect(toggleFullscreenMock).toHaveBeenCalledTimes(1);
  });
});
