import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SymbolSearchDialog } from "./symbol-search-dialog";
import { useDashboardStore } from "@/store/dashboard-store";
import { MARKET_CATALOG } from "@/features/market/domain/market.types";

const directoryResults = [
  { id: "binance-spot:BTCUSDT", providerId: "binance-spot", exchange: "BINANCE", ticker: "BTCUSDT", providerSymbol: "BTCUSDT", name: "BTC / USDT", baseAsset: "BTC", quoteAsset: "USDT", productType: "spot", feedAvailable: true, category: "Crypto" },
  { id: "binance-usdm-futures:BTCUSDT", providerId: "binance-usdm-futures", exchange: "BINANCE", ticker: "BTCUSDT.P", providerSymbol: "BTCUSDT", name: "BTC / USDT", baseAsset: "BTC", quoteAsset: "USDT", productType: "perpetual", feedAvailable: true, category: "Crypto" },
  { id: "bingx-spot:BTC-USDT", providerId: "bingx-spot", exchange: "BINGX", ticker: "BTC-USDT", providerSymbol: "BTC-USDT", name: "BTC / USDT", baseAsset: "BTC", quoteAsset: "USDT", productType: "spot", feedAvailable: true, category: "Crypto" },
  { id: "bingx-swap:BTC-USDT", providerId: "bingx-swap", exchange: "BINGX", ticker: "BTCUSDT.P", providerSymbol: "BTC-USDT", name: "BTC / USDT", baseAsset: "BTC", quoteAsset: "USDT", productType: "perpetual", feedAvailable: true, category: "Crypto" },
  { id: "bybit-spot:BTCUSDT", providerId: "bybit-spot", exchange: "BYBIT", ticker: "BTCUSDT", providerSymbol: "BTCUSDT", name: "BTC / USDT", baseAsset: "BTC", quoteAsset: "USDT", productType: "spot", feedAvailable: true, category: "Crypto" },
  { id: "okx-spot:BTC-USDT", providerId: "okx-spot", exchange: "OKX", ticker: "BTC-USDT", providerSymbol: "BTC-USDT", name: "BTC / USDT", baseAsset: "BTC", quoteAsset: "USDT", productType: "spot", feedAvailable: true, category: "Crypto" },
  { id: "binance-spot:ETHUSDT", providerId: "binance-spot", exchange: "BINANCE", ticker: "ETHUSDT", providerSymbol: "ETHUSDT", name: "ETH / USDT", baseAsset: "ETH", quoteAsset: "USDT", productType: "spot", feedAvailable: true, category: "Crypto" },
];

describe("SymbolSearchDialog", () => {
  it("removes modal chrome and keeps category filters separate from the scrollable results", async () => {
    render(<SymbolSearchDialog onClose={vi.fn()} />);

    expect(screen.getByRole("navigation", { name: "Filter symbol categories" })).toBeInTheDocument();
    expect(document.querySelectorAll('[data-slot="modal-footer"]')).toHaveLength(0);
    expect(screen.queryByRole("heading", { name: "Search Symbol" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Close symbol search" })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Search Symbol" })).toBeInTheDocument();
    expect(screen.getByRole("listbox", { name: "Symbol search results" })).toBeInTheDocument();
  });
  beforeEach(() => {
    useDashboardStore.setState({ selectedSymbol: "BTCUSD", selectedInstrument: MARKET_CATALOG[0], timeframe: "1D", providerId: "binance-spot" });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      results: directoryResults,
      unavailableProviders: [],
    }), { status: 200, headers: { "Content-Type": "application/json" } })));
  });

  afterEach(() => vi.unstubAllGlobals());

  it("prefills the active provider and symbol and focuses the search input when opened", async () => {
    render(<SymbolSearchDialog onClose={vi.fn()} />);

    const input = screen.getByRole("textbox", { name: "Search symbol or exchange" });
    expect(input).toHaveValue("BINANCE-SPOT:BTCUSD");
    await waitFor(() => expect(input).toHaveFocus());
  });

  it("loads public directory results and selects a connected provider instrument", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<SymbolSearchDialog onClose={onClose} />);

    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(7));
    await user.click(screen.getByRole("option", { name: /ETHUSDT.*BINANCE.*LIVE/ }));

    expect(useDashboardStore.getState().selectedSymbol).toBe("ETHUSD");
    expect(useDashboardStore.getState().providerId).toBe("binance-spot");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("selects a non-canonical USDT pair without replacing its exchange-native symbol", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      results: [{
        id: "binance-spot:DOGEUSDT", providerId: "binance-spot", exchange: "BINANCE",
        ticker: "DOGEUSDT", providerSymbol: "DOGEUSDT", name: "DOGE / USDT",
        baseAsset: "DOGE", quoteAsset: "USDT", productType: "spot", feedAvailable: true, category: "Crypto",
      }], unavailableProviders: [], unconfiguredProviders: [],
    }), { status: 200, headers: { "Content-Type": "application/json" } })));
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<SymbolSearchDialog onClose={onClose} />);

    await user.click(await screen.findByRole("option", { name: /DOGEUSDT.*BINANCE.*LIVE/ }));

    expect(useDashboardStore.getState().selectedSymbol).toBe("DOGEUSDT");
    expect(useDashboardStore.getState().selectedInstrument).toMatchObject({
      symbol: "DOGEUSDT", providerSymbol: "DOGEUSDT", exchange: "BINANCE", productType: "spot", quoteCurrency: "USDT",
    });
    expect(useDashboardStore.getState().providerId).toBe("binance-spot");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("uppercases input and filters exchange:ticker perpetual symbols", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<SymbolSearchDialog onClose={onClose} />);

    const input = screen.getByRole("textbox", { name: "Search symbol or exchange" });
    await user.clear(input);
    await user.type(input, "binance:btcusdt.p");

    expect(input).toHaveValue("BINANCE:BTCUSDT.P");
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(7));
    await user.click(screen.getByRole("option", { name: /BTCUSDT\.P.*BINANCE.*LIVE/ }));

    expect(useDashboardStore.getState().selectedSymbol).toBe("BTCUSD");
    expect(useDashboardStore.getState().providerId).toBe("binance-usdm-futures");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("selects a live ETF using its provider-native symbol and exchange", async () => {
    const etf = {
      id: "twelve-data:QQQ:NASDAQ", providerId: "twelve-data", exchange: "NASDAQ",
      ticker: "QQQ", providerSymbol: "QQQ", name: "Invesco QQQ Trust", baseAsset: "QQQ",
      quoteAsset: "USD", productType: "etf", feedAvailable: true, category: "Equity",
    };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      results: [etf], unavailableProviders: [], unconfiguredProviders: [],
    }), { status: 200, headers: { "Content-Type": "application/json" } })));
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<SymbolSearchDialog onClose={onClose} />);
    await waitFor(() => expect(screen.getByRole("option", { name: /QQQ.*NASDAQ.*LIVE/ })).toBeInTheDocument());
    await user.click(screen.getByRole("option", { name: /QQQ.*NASDAQ.*LIVE/ }));
    expect(useDashboardStore.getState().selectedSymbol).toBe("QQQ");
    expect(useDashboardStore.getState().selectedInstrument.exchange).toBe("NASDAQ");
    expect(useDashboardStore.getState().selectedInstrument.productType).toBe("etf");
    expect(useDashboardStore.getState().providerId).toBe("twelve-data");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("selects a Twelve Data commodity pair with its native slash symbol", async () => {
    const commodity = {
      id: "twelve-data:COMMODITY:XAU/USD", providerId: "twelve-data", exchange: "COMMODITY",
      ticker: "XAU/USD", providerSymbol: "XAU/USD", name: "Gold Spot / U.S. Dollar", baseAsset: "XAU",
      quoteAsset: "USD", productType: "commodity", feedAvailable: true, feedLabel: "LIVE", category: "Commodity",
    };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      results: [commodity], unavailableProviders: [], unconfiguredProviders: [],
    }), { status: 200, headers: { "Content-Type": "application/json" } })));
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<SymbolSearchDialog onClose={onClose} />);
    await waitFor(() => expect(screen.getByRole("option", { name: /XAU\/USD.*COMMODITY.*LIVE/ })).toBeInTheDocument());
    await user.click(screen.getByRole("option", { name: /XAU\/USD.*COMMODITY.*LIVE/ }));
    expect(useDashboardStore.getState().selectedSymbol).toBe("XAU/USD");
    expect(useDashboardStore.getState().selectedInstrument.productType).toBe("commodity");
    expect(useDashboardStore.getState().selectedInstrument.quoteCurrency).toBe("USD");
    expect(useDashboardStore.getState().providerId).toBe("twelve-data");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("selects Alpha Vantage end-of-day instruments with region metadata and 1D timeframe", async () => {
    const result = {
      id: "alpha-vantage:United States:SPY",
      providerId: "alpha-vantage",
      exchange: "",
      marketRegion: "United States",
      ticker: "SPY",
      providerSymbol: "SPY",
      name: "SPDR S&P 500 ETF Trust",
      baseAsset: "SPY",
      quoteAsset: "USD",
      productType: "etf",
      feedAvailable: true,
      feedLabel: "EOD",
      category: "Equity",
    };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      results: [result], unavailableProviders: [], unconfiguredProviders: [],
    }), { status: 200, headers: { "Content-Type": "application/json" } })));
    useDashboardStore.getState().setTimeframe("15m");
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<SymbolSearchDialog onClose={onClose} />);

    const option = await screen.findByRole("option", { name: /SPY.*United States.*EOD/ });
    await user.click(option);
    expect(useDashboardStore.getState().selectedSymbol).toBe("SPY");
    expect(useDashboardStore.getState().selectedInstrument.marketRegion).toBe("United States");
    expect(useDashboardStore.getState().providerId).toBe("alpha-vantage");
    expect(useDashboardStore.getState().timeframe).toBe("1D");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("selects a Capital.com CFD as a broker-specific instrument", async () => {
    const cfd = {
      id: "capital-com:CFD:AAPL_CFD", providerId: "capital-com", exchange: "CAPITAL.COM",
      ticker: "AAPL_CFD", providerSymbol: "AAPL_CFD", name: "Apple CFD", baseAsset: "AAPL_CFD",
      quoteAsset: "USD", productType: "cfd", feedAvailable: true, feedLabel: "LIVE", category: "CFD",
    };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      results: [cfd], unavailableProviders: [], unconfiguredProviders: [],
    }), { status: 200, headers: { "Content-Type": "application/json" } })));
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<SymbolSearchDialog onClose={onClose} />);
    const option = await screen.findByRole("option", { name: /AAPL_CFD.*CAPITAL.COM.*LIVE/ });
    await user.click(option);
    expect(useDashboardStore.getState().selectedSymbol).toBe("AAPL_CFD");
    expect(useDashboardStore.getState().selectedInstrument).toMatchObject({
      productType: "cfd", category: "CFD", exchange: "CAPITAL.COM", providerSymbol: "AAPL_CFD",
    });
    expect(useDashboardStore.getState().providerId).toBe("capital-com");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("selects an OANDA v20 CFD with its account-native instrument name", async () => {
    const cfd = {
      id: "oanda-v20:CFD:US30_USD", providerId: "oanda-v20", exchange: "OANDA",
      ticker: "US30_USD", providerSymbol: "US30_USD", name: "US Wall St 30", baseAsset: "US30",
      quoteAsset: "USD", productType: "cfd", feedAvailable: true, feedLabel: "LIVE", category: "CFD",
    };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      results: [cfd], unavailableProviders: [], unconfiguredProviders: [],
    }), { status: 200, headers: { "Content-Type": "application/json" } })));
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<SymbolSearchDialog onClose={onClose} />);
    const option = await screen.findByRole("option", { name: /US30_USD.*OANDA.*LIVE/ });
    await user.click(option);
    expect(useDashboardStore.getState().selectedSymbol).toBe("US30_USD");
    expect(useDashboardStore.getState().selectedInstrument).toMatchObject({
      productType: "cfd", category: "CFD", exchange: "OANDA", providerSymbol: "US30_USD",
    });
    expect(useDashboardStore.getState().providerId).toBe("oanda-v20");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("selects Bybit Spot with its native symbol and spot product type", async () => {
    const user = userEvent.setup();
    render(<SymbolSearchDialog onClose={vi.fn()} />);
    await user.click(await screen.findByRole("option", { name: /BYBIT.*LIVE/ }));
    expect(useDashboardStore.getState().providerId).toBe("bybit-spot");
    expect(useDashboardStore.getState().selectedInstrument).toMatchObject({ exchange: "BYBIT", productType: "spot", providerSymbol: "BTCUSDT" });
  });

  it("selects OKX Spot with its exchange-native instrument id", async () => {
    const user = userEvent.setup();
    render(<SymbolSearchDialog onClose={vi.fn()} />);
    await user.click(await screen.findByRole("option", { name: /OKX.*LIVE/ }));
    expect(useDashboardStore.getState().providerId).toBe("okx-spot");
    expect(useDashboardStore.getState().selectedInstrument).toMatchObject({ exchange: "OKX", productType: "spot", providerSymbol: "BTC-USDT" });
  });

  it("selects BingX Spot with its native symbol and spot product type", async () => {
    const user = userEvent.setup();
    render(<SymbolSearchDialog onClose={vi.fn()} />);
    const option = await screen.findByRole("option", { name: /BTC-USDT.*SPOT.*BINGX.*LIVE/ });
    expect(option).toBeEnabled();
    await user.click(option);
    expect(useDashboardStore.getState().providerId).toBe("bingx-spot");
    expect(useDashboardStore.getState().selectedInstrument).toMatchObject({
      exchange: "BINGX", productType: "spot", providerSymbol: "BTC-USDT",
    });
  });

  it("selects a connected BingX perpetual instrument using its native contract symbol", async () => {
    const user = userEvent.setup();
    render(<SymbolSearchDialog onClose={vi.fn()} />);

    const option = await screen.findByRole("option", { name: /BTCUSDT\.P.*PERPETUAL.*BINGX.*LIVE/ });
    expect(option).toBeEnabled();
    await user.click(option);

    expect(useDashboardStore.getState().providerId).toBe("bingx-swap");
    expect(useDashboardStore.getState().selectedSymbol).toBe("BTCUSD");
    expect(useDashboardStore.getState().selectedInstrument).toMatchObject({
      exchange: "BINGX", productType: "perpetual", providerSymbol: "BTC-USDT",
    });
  });

  it("filters the expanded Twelve Data catalogue while keeping unsupported asset classes disabled", async () => {
    const discovered = [
      { id: "twelve-data:INDEX:GOLDIDX", providerId: "twelve-data", exchange: "INDEX", ticker: "GOLDIDX", providerSymbol: "GOLDIDX", name: "Gold Index", baseAsset: "GOLDIDX", quoteAsset: "USD", productType: "index", feedAvailable: false, feedLabel: "CATALOG", category: "Index" },
      { id: "twelve-data:COMMODITY:GOLD", providerId: "twelve-data", exchange: "COMMODITY", ticker: "GOLD", providerSymbol: "GOLD", name: "Gold Spot", baseAsset: "GOLD", quoteAsset: "USD", productType: "commodity", feedAvailable: false, feedLabel: "CATALOG", category: "Commodity" },
      { id: "twelve-data:FUND:GOLDMF", providerId: "twelve-data", exchange: "OTC", ticker: "GOLDMF", providerSymbol: "GOLDMF", name: "Gold Mutual Fund", baseAsset: "GOLDMF", quoteAsset: "USD", productType: "mutual-fund", feedAvailable: false, feedLabel: "CATALOG", category: "Fund" },
    ];
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ results: discovered, nextOffset: null }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    })));
    const user = userEvent.setup();
    render(<SymbolSearchDialog onClose={vi.fn()} />);

    const indexOption = await screen.findByRole("option", { name: /GOLDIDX.*CATALOG/ });
    expect(indexOption).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Índices" }));
    expect(screen.getByRole("option", { name: /GOLDIDX.*CATALOG/ })).toBeDisabled();
    expect(screen.queryByRole("option", { name: /GOLDMF/ })).not.toBeInTheDocument();
  });

  it("closes with Escape", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<SymbolSearchDialog onClose={onClose} />);

    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledOnce();
  });
  it("loads the next page of directory results on demand", async () => {
    const nextPage = directoryResults.map((result, index) => ({
      ...result,
      id: `next-${index}`,
      ticker: `NEXT${index}USDT`,
    }));
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      return new Response(JSON.stringify(url.includes("offset=100")
        ? { results: nextPage, nextOffset: null, unavailableProviders: [] }
        : { results: directoryResults, nextOffset: 100, unavailableProviders: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<SymbolSearchDialog onClose={vi.fn()} />);

    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(7));
    await user.click(screen.getByRole("button", { name: "Load more symbols" }));
    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(14));
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("offset=100"), expect.any(Object));
  });

});
