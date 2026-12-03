import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useDashboardStore } from "@/store/dashboard-store";
import { MARKET_CATALOG } from "@/features/market/domain/market.types";
import { useMarketStream } from "./use-market-stream";

class FakeEventSource {
  static instances: FakeEventSource[] = [];
  readonly listeners = new Map<string, Set<(event: MessageEvent<string>) => void>>();
  closed = false;
  onerror: ((event: Event) => void) | null = null;

  constructor(readonly url: string) { FakeEventSource.instances.push(this); }
  addEventListener(type: string, listener: EventListenerOrEventListenerObject) {
    const callbacks = this.listeners.get(type) ?? new Set<(event: MessageEvent<string>) => void>();
    callbacks.add(listener as (event: MessageEvent<string>) => void);
    this.listeners.set(type, callbacks);
  }
  dispatch(type: string, payload: unknown) {
    const event = new MessageEvent(type, { data: JSON.stringify(payload) });
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }
  close() { this.closed = true; }
}

const quote = (providerId: "binance-spot" | "bybit-spot" | "okx-spot" | "bingx-spot", symbol: string, price: number) => ({
  providerId, symbol, bid: price - 0.5, ask: price + 0.5, price, timestamp: 1_796_169_600_000,
});

describe("useMarketStream multi-exchange subscriptions", () => {
  beforeEach(() => {
    FakeEventSource.instances = [];
    vi.stubGlobal("EventSource", FakeEventSource);
    useDashboardStore.setState({ selectedSymbol: "BTCUSD", selectedInstrument: MARKET_CATALOG[0], providerId: "binance-spot" });
  });

  afterEach(() => vi.unstubAllGlobals());

  it("opens one SSE subscription for all four Spot exchanges and retains quotes while changing chart venue", () => {
    const { result } = renderHook(() => useMarketStream());
    expect(FakeEventSource.instances).toHaveLength(1);
    const source = FakeEventSource.instances[0];
    if (!source) throw new Error("EventSource was not initialized");
    const params = new URL(source.url, "http://localhost").searchParams;
    expect(params.get("providers")).toBe("binance-spot,bybit-spot,okx-spot,bingx-spot");
    expect(params.get("productType")).toBe("spot");
    expect(params.get("baseAsset")).toBe("BTC");
    expect(params.get("quoteAsset")).toBe("USDT");

    act(() => {
      source.dispatch("quote", quote("binance-spot", "BTCUSDT", 100));
      source.dispatch("quote", quote("bybit-spot", "BTCUSDT", 101));
      source.dispatch("quote", quote("okx-spot", "BTC-USDT", 102));
      source.dispatch("quote", quote("bingx-spot", "BTC-USDT", 103));
    });
    expect(result.current.quotes).toHaveLength(4);
    expect(result.current.providerStatuses["bingx-spot"]).toBe("live");
    expect(result.current.quote?.providerId).toBe("binance-spot");
    expect(result.current.quote?.price).toBe(100);

    act(() => useDashboardStore.setState({
      providerId: "bybit-spot",
      selectedInstrument: { ...MARKET_CATALOG[0], exchange: "BYBIT", providerSymbol: "BTCUSDT", baseAsset: "BTC", quoteAsset: "USDT" },
    }));
    expect(result.current.quote?.providerId).toBe("bybit-spot");
    expect(result.current.quote?.price).toBe(101);
    expect(FakeEventSource.instances).toHaveLength(1);
    expect(source.closed).toBe(false);
  });

  it.each([
    ["FDUSD", "binance-spot"],
    ["EUR", "okx-spot"],
    ["BTC", "okx-spot"],
  ] as const)("limits %s Spot subscriptions to the validated provider", (quoteAsset, provider) => {
    useDashboardStore.setState({
      selectedSymbol: `ETH${quoteAsset}`,
      providerId: provider,
      selectedInstrument: {
        ...MARKET_CATALOG[0], symbol: `ETH${quoteAsset}`, ticker: `ETH${quoteAsset}`, productType: "spot",
        exchange: provider === "binance-spot" ? "BINANCE" : "OKX",
        providerSymbol: provider === "okx-spot" ? `ETH-${quoteAsset}` : `ETH${quoteAsset}`,
        baseAsset: "ETH", quoteAsset, quoteCurrency: quoteAsset, volumeCurrency: quoteAsset,
      },
    });
    renderHook(() => useMarketStream());
    const source = FakeEventSource.instances[0];
    if (!source) throw new Error("EventSource was not initialized");
    const params = new URL(source.url, "http://localhost").searchParams;
    expect(params.get("providers")).toBe(provider);
    expect(params.get("quoteAsset")).toBe(quoteAsset);
  });

  it("subscribes only to venues with verified USDC perpetual support", () => {
    useDashboardStore.setState({
      selectedSymbol: "BTCUSDC.P",
      providerId: "binance-usdm-futures",
      selectedInstrument: {
        ...MARKET_CATALOG[0], symbol: "BTCUSDC.P", ticker: "BTCUSDC.P", productType: "perpetual",
        exchange: "BINANCE", providerSymbol: "BTCUSDC", baseAsset: "BTC", quoteAsset: "USDC",
        quoteCurrency: "USDC", volumeCurrency: "USDC",
      },
    });
    renderHook(() => useMarketStream());
    const source = FakeEventSource.instances[0];
    if (!source) throw new Error("EventSource was not initialized");
    const params = new URL(source.url, "http://localhost").searchParams;
    expect(params.get("providers")).toBe("binance-usdm-futures,bybit-linear,bingx-swap,bitunix-futures");
    expect(params.get("quoteAsset")).toBe("USDC");
  });

  it("does not stream Bitunix USD inverse contracts before their volume units are validated", () => {
    useDashboardStore.setState({
      selectedSymbol: "BTCUSD.P",
      providerId: "bitunix-futures",
      selectedInstrument: {
        ...MARKET_CATALOG[0], symbol: "BTCUSD.P", ticker: "BTCUSD.P", productType: "perpetual",
        exchange: "BITUNIX", providerSymbol: "BTCUSD", baseAsset: "BTC", quoteAsset: "USD",
        quoteCurrency: "USD", volumeCurrency: "USD",
      },
    });
    renderHook(() => useMarketStream());
    expect(FakeEventSource.instances).toHaveLength(0);
  });

  it("closes all exchange subscriptions when the selected instrument changes to a non-streamed asset", () => {
    const { rerender } = renderHook(() => useMarketStream());
    const source = FakeEventSource.instances[0];
    if (!source) throw new Error("EventSource was not initialized");
    act(() => useDashboardStore.setState({
      selectedSymbol: "AAPL",
      selectedInstrument: MARKET_CATALOG[3],
      providerId: "twelve-data",
    }));
    rerender();
    expect(source.closed).toBe(true);
  });
});
