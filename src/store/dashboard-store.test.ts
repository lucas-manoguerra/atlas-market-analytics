import { beforeEach, describe, expect, it } from "vitest";
import { useDashboardStore } from "./dashboard-store";

describe("dashboard store", () => {
  beforeEach(() => {
    useDashboardStore.setState({
      selectedSymbol: "BTCUSD",
      timeframe: "1D",
      providerId: "binance-spot",
    });
  });

  it("starts with Binance public data selected for the default crypto symbol", () => {
    expect(useDashboardStore.getState().providerId).toBe("binance-spot");
  });

  it("keeps the active Binance provider when selecting another supported crypto market", () => {
    useDashboardStore.getState().setSelectedSymbol("ETHUSD");

    expect(useDashboardStore.getState().selectedSymbol).toBe("ETHUSD");
    expect(useDashboardStore.getState().providerId).toBe("binance-spot");
  });

  it("falls back to the demo provider for unsupported asset classes", () => {
    useDashboardStore.getState().setSelectedSymbol("AAPL");

    expect(useDashboardStore.getState().selectedSymbol).toBe("AAPL");
    expect(useDashboardStore.getState().providerId).toBe("mock");
  });

  it("allows switching providers explicitly", () => {
    useDashboardStore.getState().setProviderId("mock");

    expect(useDashboardStore.getState().providerId).toBe("mock");
  });
});
