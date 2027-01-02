import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import * as backend from "../services/backend.js";
import { DEFAULT_SETTINGS } from "../state/settings.js";

vi.mock("../services/backend.js", () => ({
  pickFile: vi.fn().mockResolvedValue(""),
  pickFolder: vi.fn().mockResolvedValue(""),
  readDocument: vi.fn(),
  listDir: vi.fn().mockResolvedValue([]),
  recentFiles: vi.fn().mockResolvedValue([]),
  onFileOpened: vi.fn(() => () => {}),
  onFileChanged: vi.fn(() => () => {}),
  watchFile: vi.fn().mockResolvedValue(undefined),
  unwatchFile: vi.fn().mockResolvedValue(undefined),
  openExternalUrl: vi.fn().mockResolvedValue(undefined),
  toggleFullscreen: vi.fn().mockResolvedValue(undefined),
  getSettings: vi.fn(),
  saveSettings: vi.fn(),
  resetSettings: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  backend.getSettings.mockResolvedValue({ ...DEFAULT_SETTINGS });
  backend.saveSettings.mockImplementation(async (next) => ({
    ...DEFAULT_SETTINGS,
    ...next,
  }));
  backend.resetSettings.mockResolvedValue({ ...DEFAULT_SETTINGS });
});

describe("ThemeStudio", () => {
  it("shows all 12 themes across 4 categories, supports favorites, variant toggle, and reverts preview on Esc", async () => {
    render(<App />);
    await screen.findByText("No recent files");

    fireEvent.click(screen.getByRole("button", { name: "Open Theme Studio" }));
    const studio = await screen.findByRole("dialog", { name: "Theme Studio" });

    // All 12 themes rendered initially.
    expect(within(studio).getAllByRole("article")).toHaveLength(12);

    // Filter by category tab.
    fireEvent.click(within(studio).getByRole("tab", { name: /Gen Z & Creative/ }));
    await waitFor(() =>
      expect(within(studio).getAllByRole("article")).toHaveLength(3),
    );
    expect(within(studio).getByText("Acid Green")).toBeInTheDocument();
    expect(within(studio).getByText("Cyberpunk")).toBeInTheDocument();
    expect(within(studio).getByText("Y2K Chrome")).toBeInTheDocument();

    // Toggle Acid Green light variant and start live preview.
    fireEvent.click(
      within(studio).getByRole("button", { name: "Acid Green light variant" }),
    );
    const acidCard = within(studio)
      .getByText("Acid Green")
      .closest("article");
    fireEvent.click(
      within(acidCard).getByRole("button", { name: "Live Preview" }),
    );
    expect(document.documentElement.getAttribute("data-theme")).toBe("acid-green");
    expect(document.documentElement.getAttribute("data-variant")).toBe("light");

    // Favorite Cyberpunk and verify Favorites tab.
    fireEvent.click(
      within(studio).getByRole("button", {
        name: "Add Cyberpunk to favorites",
      }),
    );
    fireEvent.click(within(studio).getByRole("tab", { name: /Favorites/ }));
    await waitFor(() =>
      expect(within(studio).getAllByRole("article")).toHaveLength(1),
    );
    expect(within(studio).getByText("Cyberpunk")).toBeInTheDocument();

    // Closing with Esc reverts the unsaved live preview back to linear-dark.
    fireEvent.keyDown(window, { key: "Escape" });
    expect(document.documentElement.getAttribute("data-theme")).toBe(
      "linear-dark",
    );
  });
});
