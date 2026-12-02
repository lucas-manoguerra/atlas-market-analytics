import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SymbolSearchDialog } from "./symbol-search-dialog";
import { useDashboardStore } from "@/store/dashboard-store";

describe("SymbolSearchDialog", () => {
  beforeEach(() => {
    useDashboardStore.setState({ selectedSymbol: "BTCUSD", timeframe: "1D", providerId: "binance-spot" });
  });

  it("searches across connected providers and updates the selected symbol", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<SymbolSearchDialog onClose={onClose} />);

    await user.type(screen.getByRole("textbox", { name: "Search symbol or exchange" }), "ETH");
    expect(screen.getAllByRole("option")).toHaveLength(4);
    await user.click(screen.getAllByRole("option")[0]!);

    expect(useDashboardStore.getState().selectedSymbol).toBe("ETHUSD");
    expect(useDashboardStore.getState().providerId).toBe("binance-spot");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("uppercases input and filters exchange:ticker perpetual symbols", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<SymbolSearchDialog onClose={onClose} />);

    const input = screen.getByRole("textbox", { name: "Search symbol or exchange" });
    await user.type(input, "binance:btcusdt.p");

    expect(input).toHaveValue("BINANCE:BTCUSDT.P");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(screen.getByRole("option", { name: /BTCUSDT\.P.*Binance USDⓈ-M/ })).toBeInTheDocument();

    await user.keyboard("{Enter}");
    expect(useDashboardStore.getState().selectedSymbol).toBe("BTCUSD");
    expect(useDashboardStore.getState().providerId).toBe("binance-usdm-futures");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("filters by provider prefix", async () => {
    const user = userEvent.setup();
    render(<SymbolSearchDialog onClose={vi.fn()} />);

    await user.type(screen.getByRole("textbox", { name: "Search symbol or exchange" }), "BYBIT:");
    expect(screen.getAllByRole("option")).toHaveLength(3);
    expect(screen.getAllByText("BYBIT")).toHaveLength(3);
  });

  it("closes with Escape", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<SymbolSearchDialog onClose={onClose} />);

    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledOnce();
  });
});
