import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { WatchlistPanel } from "./watchlist-panel";
import { useDashboardStore } from "@/store/dashboard-store";

describe("WatchlistPanel", () => {
  beforeEach(() => {
    useDashboardStore.setState({ selectedSymbol: "BTCUSD", timeframe: "1D" });
  });

  it("renders the supported assets and marks the selected instrument", () => {
    render(<WatchlistPanel />);

    expect(screen.getByRole("heading", { name: "Watchlist" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Select Bitcoin / U.S. Dollar" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Select Ethereum / U.S. Dollar" })).toHaveAttribute("aria-pressed", "false");
  });

  it("updates the global market selection when an asset is chosen", async () => {
    const user = userEvent.setup();
    render(<WatchlistPanel />);

    await user.click(screen.getByRole("button", { name: "Select Ethereum / U.S. Dollar" }));

    expect(useDashboardStore.getState().selectedSymbol).toBe("ETHUSD");
    expect(screen.getByRole("button", { name: "Select Ethereum / U.S. Dollar" })).toHaveAttribute("aria-pressed", "true");
  });

  it("has no automated WCAG 2.1 A/AA violations", async () => {
    const { container } = render(<WatchlistPanel />);
    const results = await axe.run(container, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
    });

    expect(results.violations).toHaveLength(0);
  });
});
