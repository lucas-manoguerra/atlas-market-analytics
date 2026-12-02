import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SymbolSearchDialog } from "./symbol-search-dialog";
import { useDashboardStore } from "@/store/dashboard-store";

describe("SymbolSearchDialog", () => {
  beforeEach(() => {
    useDashboardStore.setState({ selectedSymbol: "BTCUSD", timeframe: "1D" });
  });

  it("filters symbols and updates the global selection", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<SymbolSearchDialog onClose={onClose} />);

    await user.type(screen.getByRole("textbox", { name: "Search by symbol or company" }), "ETH");
    await user.click(screen.getByRole("button", { name: /ETHUSD/ }));

    expect(useDashboardStore.getState().selectedSymbol).toBe("ETHUSD");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("closes with Escape", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<SymbolSearchDialog onClose={onClose} />);

    await user.keyboard("{Escape}");

    expect(onClose).toHaveBeenCalledOnce();
  });
});
