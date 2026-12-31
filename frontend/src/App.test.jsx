import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import App from "./App";

describe("App shell", () => {
  it("renders the toolbar, sidebar, document, outline and status bar", () => {
    render(<App />);

    expect(screen.getByRole("banner")).toHaveTextContent("Prevu");
    expect(
      screen.getByRole("complementary", { name: "Files" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("main", { name: "Document" })).toHaveTextContent(
      "Open a Markdown file to preview it",
    );
    expect(
      screen.getByRole("complementary", { name: "Outline" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("contentinfo")).toHaveTextContent("Read-only");
  });

  it("tells the user that files are never modified", () => {
    render(<App />);

    expect(screen.getByText(/never changes your files/i)).toBeInTheDocument();
  });
});
