import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProviderDirectory } from "./provider-directory";

describe("ProviderDirectory", () => {
  it("shows the 207-entry directory and identifies data providers separately", () => {
    render(<ProviderDirectory />);

    expect(screen.getByRole("heading", { name: "Market data ecosystem" })).toBeInTheDocument();
    expect(screen.getByText("207")).toBeInTheDocument();
    expect(screen.getByText("32")).toBeInTheDocument();
    expect(screen.getByText("Showing 1–30 of 207")).toBeInTheDocument();
  });

  it("paginates directory results instead of mounting the full catalogue", async () => {
    const user = userEvent.setup();
    render(<ProviderDirectory />);

    await user.click(screen.getByRole("button", { name: "Next" }));

    expect(screen.getByText("Showing 31–60 of 207")).toBeInTheDocument();
    expect(screen.getByText("Page 2 / 7")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeEnabled();
  });

  it("filters provider entries by search query", async () => {
    const user = userEvent.setup();
    render(<ProviderDirectory />);

    await user.type(screen.getByRole("textbox", { name: "Search providers" }), "Massive");

    expect(screen.getByRole("heading", { name: "Massive" })).toBeInTheDocument();
    expect(screen.getByText("1 / 207 entries")).toBeInTheDocument();
  });

  it("filters by category", async () => {
    const user = userEvent.setup();
    render(<ProviderDirectory />);

    await user.click(screen.getByRole("button", { name: "Market data" }));

    expect(screen.getByRole("heading", { name: "Alpha Vantage" })).toBeInTheDocument();
    expect(screen.getByText("32 / 207 entries")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Zipline Reloaded" })).not.toBeInTheDocument();
  });

  it("builds a comparison matrix for a shortlist of providers", async () => {
    const user = userEvent.setup();
    render(<ProviderDirectory />);

    await user.click(screen.getAllByRole("button", { name: "Compare" })[0]!);

    expect(screen.getByText("Comparison shortlist · 1/4")).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Provider comparison" })).toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "Market coverage" })).toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "Pricing notes" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Added" })).toHaveAttribute("aria-pressed", "true");
  });
});
