// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET, parseSymbolSearchQuery } from "./route";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("market symbol directory", () => {
  it("normalizes exchange-qualified queries to uppercase", () => {
    expect(parseSymbolSearchQuery("bingx:btcusdt.p")).toEqual({
      exchange: "BINGX",
      term: "BTCUSDT.P",
    });
    expect(parseSymbolSearchQuery("eth")).toEqual({ exchange: null, term: "ETH" });
  });

  it("rejects an empty search", async () => {
    const response = await GET(new Request("http://localhost/api/market/symbols"));
    expect(response.status).toBe(400);
  });

  it("rejects oversized and unsafe symbol search terms", async () => {
    const unsafe = await GET(new Request("http://localhost/api/market/symbols?q=AAPL%26apikey%3Dsecret"));
    const oversized = await GET(new Request("http://localhost/api/market/symbols?q=" + "A".repeat(81)));
    expect(unsafe.status).toBe(400);
    expect(oversized.status).toBe(400);
  });

  it("aggregates public provider directories and preserves feed availability", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      let payload: unknown;
      if (url.includes("data-api.binance.vision")) {
        payload = [{ symbol: "BTCUSDT", price: "65000" }];
      } else if (url.includes("fapi.binance.com")) {
        payload = { symbols: [{ symbol: "BTCUSDT", baseAsset: "BTC", quoteAsset: "USDT", status: "TRADING", contractType: "PERPETUAL" }] };
      } else if (url.includes("api.bybit.com")) {
        payload = { retCode: 0, result: { list: [{ symbol: "BTCUSDT", baseCoin: "BTC", quoteCoin: "USDT", status: "Trading", contractType: "LinearPerpetual" }], nextPageCursor: "" } };
      } else if (url.includes("www.okx.com") && url.includes("SPOT")) {
        payload = { code: "0", data: [{ instId: "BTC-USDT", baseCcy: "BTC", quoteCcy: "USDT", state: "live" }] };
      } else if (url.includes("www.okx.com")) {
        payload = { code: "0", data: [{ instId: "BTC-USDT-SWAP", ctValCcy: "BTC", state: "live" }] };
      } else if (url.includes("open-api.bingx.com") && url.includes("/openApi/spot/")) {
        payload = { code: 0, data: { symbols: [{ symbol: "BTC-USDT", status: 1 }] } };
      } else {
        payload = { code: 0, data: [{ symbol: "BTC-USDT", asset: "BTC", currency: "USDT", status: 1 }] };
      }
      return new Response(JSON.stringify(payload), { status: 200, headers: { "Content-Type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(new Request("http://localhost/api/market/symbols?q=BTC"));
    const payload = await response.json() as {
      results: Array<{ providerId: string; ticker: string; feedAvailable: boolean }>;
      totalMatches: number;
    };

    expect(response.status).toBe(200);
    expect(payload.totalMatches).toBe(8);
    expect(payload.results.map((item) => item.providerId)).toEqual(expect.arrayContaining([
      "binance-spot", "binance-usdm-futures", "bybit-linear", "bybit-spot", "okx-spot", "okx-swap", "bingx-spot", "bingx-swap",
    ]));
    expect(payload.results.find((item) => item.providerId === "bingx-swap")).toMatchObject({
      ticker: "BTCUSDT.P",
      feedAvailable: true,
    });
    expect(payload.results.find((item) => item.providerId === "okx-swap")?.ticker).toBe("BTC-USDT-SWAP");
    expect(payload.results.find((item) => item.providerId === "bybit-spot")).toMatchObject({ feedAvailable: true, feedLabel: "LIVE" });
    expect(payload.results.find((item) => item.providerId === "okx-spot")).toMatchObject({ feedAvailable: true, feedLabel: "LIVE" });
    expect(payload.results.filter((item) => item.feedAvailable)).toHaveLength(8);
  });

  it("enables only REST-and-WebSocket-validated FDUSD, EUR and BTC Spot quote families", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      let payload: unknown;
      if (url.hostname === "data-api.binance.vision") payload = [{ symbol: "BTCFDUSD", price: "65000" }];
      else if (url.hostname === "fapi.binance.com") payload = { symbols: [] };
      else if (url.hostname === "api.bybit.com") payload = { retCode: 0, result: { list: [], nextPageCursor: "" } };
      else if (url.hostname === "www.okx.com" && url.searchParams.get("instType") === "SPOT") payload = { code: "0", data: [
        { instId: "BTC-EUR", baseCcy: "BTC", quoteCcy: "EUR", state: "live" },
        { instId: "ETH-BTC", baseCcy: "ETH", quoteCcy: "BTC", state: "live" },
      ] };
      else if (url.hostname === "www.okx.com") payload = { code: "0", data: [] };
      else if (url.hostname === "open-api.bingx.com" && url.pathname.includes("/spot/")) payload = { code: 0, data: { symbols: [] } };
      else payload = { code: 0, data: [] };
      return new Response(JSON.stringify(payload), { status: 200, headers: { "Content-Type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    const response = await GET(new Request("http://localhost/api/market/symbols?q=BTC"));
    const payload = await response.json() as { results: Array<{ providerId: string; providerSymbol: string; quoteAsset: string; feedAvailable: boolean; feedLabel: string }> };
    expect(response.status).toBe(200);
    expect(payload.results).toEqual(expect.arrayContaining([
      expect.objectContaining({ providerId: "binance-spot", providerSymbol: "BTCFDUSD", quoteAsset: "FDUSD", feedAvailable: true, feedLabel: "LIVE" }),
      expect.objectContaining({ providerId: "okx-spot", providerSymbol: "BTC-EUR", quoteAsset: "EUR", feedAvailable: true, feedLabel: "LIVE" }),
      expect.objectContaining({ providerId: "okx-spot", providerSymbol: "ETH-BTC", quoteAsset: "BTC", feedAvailable: true, feedLabel: "LIVE" }),
    ]));
    expect(payload.results.filter((item) => item.feedAvailable)).toHaveLength(3);
  });

  it("marks non-canonical USDT instruments as chartable across all public exchange adapters", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      let payload: unknown;
      if (url.hostname === "data-api.binance.vision") {
        payload = [{ symbol: "DOGEUSDT", price: "0.25" }];
      } else if (url.hostname === "fapi.binance.com") {
        payload = { symbols: [{ symbol: "DOGEUSDT", baseAsset: "DOGE", quoteAsset: "USDT", status: "TRADING", contractType: "PERPETUAL" }] };
      } else if (url.hostname === "api.bybit.com") {
        const category = url.searchParams.get("category");
        payload = { retCode: 0, result: { list: [{ symbol: "DOGEUSDT", baseCoin: "DOGE", quoteCoin: "USDT", status: "Trading", contractType: "LinearPerpetual" }], nextPageCursor: "" } };
        expect(["spot", "linear"]).toContain(category);
      } else if (url.hostname === "www.okx.com" && url.searchParams.get("instType") === "SPOT") {
        payload = { code: "0", data: [{ instId: "DOGE-USDT", baseCcy: "DOGE", quoteCcy: "USDT", state: "live" }] };
      } else if (url.hostname === "www.okx.com") {
        payload = { code: "0", data: [{ instId: "DOGE-USDT-SWAP", ctValCcy: "DOGE", state: "live" }] };
      } else if (url.hostname === "open-api.bingx.com" && url.pathname.includes("/spot/")) {
        payload = { code: 0, data: { symbols: [{ symbol: "DOGE-USDT", status: 1 }] } };
      } else {
        payload = { code: 0, data: [{ symbol: "DOGE-USDT", asset: "DOGE", currency: "USDT", status: 1 }] };
      }
      return new Response(JSON.stringify(payload), { status: 200, headers: { "Content-Type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(new Request("http://localhost/api/market/symbols?q=DOGE"));
    const payload = await response.json() as { results: Array<{ providerId: string; providerSymbol: string; baseAsset: string; quoteAsset: string; feedAvailable: boolean; feedLabel: string }> };

    expect(response.status).toBe(200);
    expect(payload.results).toHaveLength(8);
    expect(payload.results.every((item) => item.feedAvailable && item.feedLabel === "LIVE")).toBe(true);
    expect(payload.results.every((item) => item.baseAsset === "DOGE" && item.quoteAsset === "USDT")).toBe(true);
    expect(payload.results.map((item) => item.providerId)).toEqual(expect.arrayContaining([
      "binance-spot", "binance-usdm-futures", "bybit-spot", "bybit-linear", "okx-spot", "okx-swap", "bingx-spot", "bingx-swap",
    ]));
  });

  it("marks only validated USDC quote families as live across exchange directories", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      let payload: unknown;
      if (url.hostname === "data-api.binance.vision") {
        payload = [{ symbol: "BTCUSDC", price: "65000" }];
      } else if (url.hostname === "fapi.binance.com") {
        payload = { symbols: [{ symbol: "BTCUSDC", baseAsset: "BTC", quoteAsset: "USDC", status: "TRADING", contractType: "PERPETUAL" }] };
      } else if (url.hostname === "api.bybit.com") {
        const category = url.searchParams.get("category");
        payload = { retCode: 0, result: { list: [category === "linear"
          ? { symbol: "BTCPERP", baseCoin: "BTC", quoteCoin: "USDC", settleCoin: "USDC", status: "Trading", contractType: "LinearPerpetual" }
          : { symbol: "BTCUSDC", baseCoin: "BTC", quoteCoin: "USDC", status: "Trading" }], nextPageCursor: "" } };
      } else if (url.hostname === "www.okx.com" && url.searchParams.get("instType") === "SPOT") {
        payload = { code: "0", data: [{ instId: "BTC-USDC", baseCcy: "BTC", quoteCcy: "USDC", state: "live" }] };
      } else if (url.hostname === "www.okx.com") {
        payload = { code: "0", data: [{ instId: "BTC-USDC-SWAP", ctValCcy: "BTC", state: "live" }] };
      } else if (url.hostname === "open-api.bingx.com" && url.pathname.includes("/spot/")) {
        payload = { code: 0, data: { symbols: [{ symbol: "BTC-USDC", status: 1 }] } };
      } else {
        payload = { code: 0, data: [{ symbol: "BTC-USDC", asset: "BTC", currency: "USDC", status: 1 }] };
      }
      return new Response(JSON.stringify(payload), { status: 200, headers: { "Content-Type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(new Request("http://localhost/api/market/symbols?q=BTC"));
    const payload = await response.json() as { results: Array<{ providerId: string; providerSymbol: string; quoteAsset: string; feedAvailable: boolean; feedLabel: string }> };

    expect(response.status).toBe(200);
    expect(payload.results).toHaveLength(8);
    expect(payload.results.filter((item) => item.feedAvailable)).toHaveLength(7);
    expect(payload.results.filter((item) => !item.feedAvailable)).toEqual([
      expect.objectContaining({ providerId: "okx-swap", providerSymbol: "BTC-USDC-SWAP", quoteAsset: "USDC", feedLabel: "CATALOG" }),
    ]);
    expect(payload.results.filter((item) => item.feedAvailable).every((item) => item.quoteAsset === "USDC" && item.feedLabel === "LIVE")).toBe(true);
    expect(payload.results.find((item) => item.providerId === "bybit-linear")?.providerSymbol).toBe("BTCPERP");
  });

  it("discovers Bitunix Spot catalogue pairs and enables only verified Futures quote families", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      const payload = url.hostname === "openapi.bitunix.com"
        ? { code: "0", data: [
            { symbol: "btcusdt", base: "BTC", quote: "USDT", fullName: "Bitcoin", isOpen: 1 },
            { symbol: "btcusdc", base: "BTC", quote: "USDC", fullName: "Bitcoin", isOpen: 1 },
            { symbol: "btceur", base: "BTC", quote: "EUR", isOpen: 0 },
          ] }
        : { code: 0, data: [
            { symbol: "BTCUSDT", base: "BTC", quote: "USDT", symbolStatus: "OPEN", isApiSupported: true },
            { symbol: "BTCUSDC", base: "BTC", quote: "USDC", symbolStatus: "OPEN", isApiSupported: true },
            { symbol: "BTCUSD", base: "BTC", quote: "USD", symbolStatus: "OPEN", isApiSupported: true },
            { symbol: "BTCUSDT-PREVIEW", base: "BTC", quote: "USDT", symbolStatus: "PREVIEW", isApiSupported: true },
            { symbol: "BTCUSDT-NOAPI", base: "BTC", quote: "USDT", symbolStatus: "OPEN", isApiSupported: false },
          ] };
      return new Response(JSON.stringify(payload), { status: 200, headers: { "Content-Type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(new Request("http://localhost/api/market/symbols?q=BITUNIX%3ABTC"));
    const payload = await response.json() as {
      results: Array<{ providerId: string; providerSymbol: string; ticker: string; productType: string; quoteAsset: string; feedAvailable: boolean; feedLabel: string }>;
    };
    expect(response.status).toBe(200);
    expect(payload.results).toHaveLength(5);
    expect(payload.results).toEqual(expect.arrayContaining([
      expect.objectContaining({ providerId: "bitunix-futures", providerSymbol: "BTCUSDT", ticker: "BTCUSDT.P", quoteAsset: "USDT", productType: "perpetual", feedAvailable: true, feedLabel: "LIVE" }),
      expect.objectContaining({ providerId: "bitunix-futures", providerSymbol: "BTCUSDC", ticker: "BTCUSDC.P", quoteAsset: "USDC", feedAvailable: true, feedLabel: "LIVE" }),
      expect.objectContaining({ providerId: "bitunix-futures", providerSymbol: "BTCUSD", ticker: "BTCUSD.P", quoteAsset: "USD", productType: "perpetual", feedAvailable: false, feedLabel: "CATALOG" }),
      expect.objectContaining({ providerId: "bitunix-spot", providerSymbol: "BTCUSDT", quoteAsset: "USDT", productType: "spot", feedAvailable: false, feedLabel: "CATALOG" }),
      expect.objectContaining({ providerId: "bitunix-spot", providerSymbol: "BTCUSDC", quoteAsset: "USDC", productType: "spot", feedAvailable: false, feedLabel: "CATALOG" }),
    ]));
    expect(payload.results.some((item) => item.providerSymbol.includes("PREVIEW") || item.providerSymbol.includes("NOAPI"))).toBe(false);
  });

  it("enables active BingX Spot USDC pairs and keeps unsupported/inactive markets catalogue-only", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      const payload = url.pathname.includes("/spot/")
        ? { code: 0, data: { symbols: [
            { symbol: "BTC-USDT", status: 1 },
            { symbol: "BTC-USDC", status: 1 },
            { symbol: "BTC-USDT-CLOSED", status: 0 },
          ] } }
        : { code: 0, data: [] };
      return new Response(JSON.stringify(payload), { status: 200, headers: { "Content-Type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(new Request("http://localhost/api/market/symbols?q=BINGX%3ABTC"));
    const payload = await response.json() as {
      results: Array<{ providerId: string; providerSymbol: string; quoteAsset: string; feedAvailable: boolean; feedLabel: string }>;
    };

    expect(response.status).toBe(200);
    expect(payload.results).toEqual([
      expect.objectContaining({ providerId: "bingx-spot", providerSymbol: "BTC-USDC", quoteAsset: "USDC", feedAvailable: true, feedLabel: "LIVE" }),
      expect.objectContaining({ providerId: "bingx-spot", providerSymbol: "BTC-USDT", quoteAsset: "USDT", feedAvailable: true, feedLabel: "LIVE" }),
    ]);
  });

  it("discovers Twelve Data equities and ETFs with provider-native exchange metadata", async () => {
    vi.stubEnv("TWELVE_DATA_API_KEY", "test-api-key");
    vi.stubEnv("TWELVE_DATA_DISPLAY_ENTITLEMENT", "internal");
    const fetchMock = vi.fn(async ( _input: RequestInfo | URL, init?: RequestInit) => {
      expect(init?.headers).toMatchObject({ Authorization: "apikey test-api-key" });
      return new Response(JSON.stringify({
        status: "ok",
        data: [
          { symbol: "QQQ", instrument_name: "Invesco QQQ Trust", exchange: "NASDAQ", currency: "USD", country: "United States", instrument_type: "ETF" },
          { symbol: "AAPL", instrument_name: "Apple Inc.", exchange: "NASDAQ", currency: "USD", instrument_type: "Common Stock" },
          { symbol: "BTC/USD", instrument_name: "Bitcoin", exchange: "Binance", currency: "USD", instrument_type: "Digital Currency" },
        ],
      }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(new Request("http://localhost/api/market/symbols?q=TWELVE%20DATA%3AQQQ"));
    const payload = await response.json() as {
      results: Array<{ providerId: string; ticker: string; exchange: string; productType: string; feedAvailable: boolean }>;
      unconfiguredProviders: string[];
    };

    expect(response.status).toBe(200);
    expect(payload.results).toEqual([
      expect.objectContaining({
        providerId: "twelve-data",
        ticker: "QQQ",
        exchange: "NASDAQ",
        productType: "etf",
        marketRegion: "United States",
        feedAvailable: true,
        feedLabel: "LIVE",
      }),
    ]);
    expect(payload.unconfiguredProviders).toEqual([]);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("discovers Twelve Data indices, commodities, funds and fixed income as catalogue-only instruments", async () => {
    vi.stubEnv("TWELVE_DATA_API_KEY", "test-api-key");
    vi.stubEnv("TWELVE_DATA_DISPLAY_ENTITLEMENT", "internal");
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      status: "ok",
      data: [
        { symbol: "GOLDIDX", instrument_name: "Gold Index", exchange: "INDEX", currency: "USD", country: "United States", instrument_type: "Index" },
        { symbol: "XAU/USD", instrument_name: "Gold Spot / U.S. Dollar", exchange: "COMMODITY", currency: "USD", country: "Global", instrument_type: "Precious Metal" },
        { symbol: "GOLDMF", instrument_name: "Gold Mutual Fund", exchange: "OTC", currency: "USD", country: "United States", instrument_type: "Mutual Fund" },
        { symbol: "GOLDBOND", instrument_name: "Gold Bond", exchange: "OTC", currency: "USD", country: "United States", instrument_type: "Bond" },
        { symbol: "GOLDW", instrument_name: "Gold Warrant", exchange: "OTC", currency: "USD", country: "United States", instrument_type: "Warrant" },
      ],
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(new Request("http://localhost/api/market/symbols?q=TWELVE-DATA%3AGOLD"));
    const payload = await response.json() as {
      results: Array<{ ticker: string; productType: string; category: string; marketRegion?: string; feedAvailable: boolean; feedLabel: string; baseAsset: string; quoteAsset: string }>;
    };

    expect(response.status).toBe(200);
    expect(payload.results).toEqual(expect.arrayContaining([
      expect.objectContaining({ ticker: "GOLDIDX", productType: "index", category: "Index", feedAvailable: false, feedLabel: "CATALOG" }),
      expect.objectContaining({ ticker: "XAU/USD", productType: "commodity", category: "Commodity", baseAsset: "XAU", quoteAsset: "USD", feedAvailable: false, feedLabel: "CATALOG" }),
      expect.objectContaining({ ticker: "GOLDMF", productType: "mutual-fund", category: "Fund", feedAvailable: false, feedLabel: "CATALOG" }),
      expect.objectContaining({ ticker: "GOLDBOND", productType: "fixed-income", category: "Fixed Income", feedAvailable: false, feedLabel: "CATALOG" }),
      expect.objectContaining({ ticker: "GOLDW", productType: "other", category: "Other", feedAvailable: false, feedLabel: "CATALOG" }),
    ]));
    expect(payload.results).toHaveLength(5);
  });

  it("enables Twelve Data commodity pairs only with the separate commodity entitlement", async () => {
    vi.stubEnv("TWELVE_DATA_API_KEY", "test-api-key");
    vi.stubEnv("TWELVE_DATA_DISPLAY_ENTITLEMENT", "internal");
    vi.stubEnv("TWELVE_DATA_COMMODITY_ENTITLEMENT", "internal");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      status: "ok",
      data: [{ symbol: "XAU/USD", instrument_name: "Gold Spot / U.S. Dollar", exchange: "COMMODITY", currency: "USD", instrument_type: "Precious Metal" }],
    }), { status: 200 })));

    const response = await GET(new Request("http://localhost/api/market/symbols?q=TWELVE-DATA%3AXAU"));
    const payload = await response.json() as { results: Array<{ ticker: string; feedAvailable: boolean; feedLabel: string }> };

    expect(response.status).toBe(200);
    expect(payload.results).toEqual([
      expect.objectContaining({ ticker: "XAU/USD", feedAvailable: true, feedLabel: "LIVE" }),
    ]);
  });

  it("discovers authenticated Capital.com CFD instruments by broker epic", async () => {
    vi.stubEnv("CAPITAL_COM_API_KEY", "test-capital-key");
    vi.stubEnv("CAPITAL_COM_IDENTIFIER", "demo@example.test");
    vi.stubEnv("CAPITAL_COM_PASSWORD", "test-password");
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/session")) {
        expect(init?.method).toBe("POST");
        expect(new Headers(init?.headers).get("X-CAP-API-KEY")).toBe("test-capital-key");
        return new Response("{}", { status: 200, headers: { CST: "cst-token", "X-SECURITY-TOKEN": "account-token" } });
      }
      expect(url.pathname).toBe("/api/v1/markets");
      expect(url.searchParams.get("searchTerm")).toBe("AAPL");
      expect(new Headers(init?.headers).get("CST")).toBe("cst-token");
      return new Response(JSON.stringify({ markets: [
        { epic: "AAPL_CFD", instrumentName: "Apple CFD", currency: "USD", marketStatus: "TRADEABLE", delayTime: 0 },
        { epic: "AAPL_CFD_DELAYED", instrumentName: "Apple CFD delayed", currency: "USD", marketStatus: "TRADEABLE", delayTime: 15 },
        { epic: "AAPL_CFD_CLOSED", instrumentName: "Closed Apple CFD", currency: "USD", marketStatus: "CLOSED" },
      ] }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(new Request("http://localhost/api/market/symbols?q=CAPITAL.COM%3AAAPL"));
    const payload = await response.json() as { results: Array<{ providerId: string; ticker: string; productType: string; category: string; feedAvailable: boolean; feedLabel: string }> };

    expect(response.status).toBe(200);
    expect(payload.results.find((item) => item.ticker === "AAPL_CFD")).toMatchObject({
      providerId: "capital-com", productType: "cfd", category: "CFD", feedAvailable: true, feedLabel: "LIVE",
    });
    expect(payload.results.find((item) => item.ticker === "AAPL_CFD_DELAYED")).toMatchObject({ feedAvailable: true, feedLabel: "DELAYED" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("includes Capital.com in unprefixed global symbol discovery when credentials are configured", async () => {
    vi.stubEnv("CAPITAL_COM_API_KEY", "test-capital-key");
    vi.stubEnv("CAPITAL_COM_IDENTIFIER", "demo@example.test");
    vi.stubEnv("CAPITAL_COM_PASSWORD", "test-password");
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/session")) {
        return new Response("{}", { status: 200, headers: { CST: "cst-token", "X-SECURITY-TOKEN": "account-token" } });
      }
      if (url.pathname.endsWith("/api/v1/markets")) {
        return new Response(JSON.stringify({ markets: [
          { epic: "AAPL_CFD", instrumentName: "Apple CFD", marketStatus: "TRADEABLE", delayTime: 0 },
        ] }), { status: 200 });
      }
      if (url.hostname === "data-api.binance.vision") return new Response("[]", { status: 200 });
      if (url.hostname === "fapi.binance.com") return new Response(JSON.stringify({ symbols: [] }), { status: 200 });
      if (url.hostname === "api.bybit.com") return new Response(JSON.stringify({ retCode: 0, result: { list: [], nextPageCursor: "" } }), { status: 200 });
      if (url.hostname === "www.okx.com") return new Response(JSON.stringify({ code: "0", data: [] }), { status: 200 });
      if (url.hostname === "open-api.bingx.com") return new Response(JSON.stringify({ code: 0, data: [] }), { status: 200 });
      throw new Error(`Unexpected provider request: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(new Request("http://localhost/api/market/symbols?q=AAPL"));
    const payload = await response.json() as { results: Array<{ providerId: string; ticker: string; feedAvailable: boolean }> };
    expect(response.status).toBe(200);
    expect(payload.results).toEqual([expect.objectContaining({ providerId: "capital-com", ticker: "AAPL_CFD", feedAvailable: true })]);
  });

  it("discovers only account-enabled OANDA v20 CFDs", async () => {
    vi.stubEnv("OANDA_API_TOKEN", "test-oanda-token");
    vi.stubEnv("OANDA_ACCOUNT_ID", "001-001-1234567-001");
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      expect(url.hostname).toBe("api-fxpractice.oanda.com");
      expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer test-oanda-token");
      return new Response(JSON.stringify({ instruments: [
        { name: "US30_USD", displayName: "US Wall St 30", type: "CFD" },
        { name: "EUR_USD", displayName: "EUR/USD", type: "CURRENCY" },
        { name: "XAU_USD", displayName: "Gold", type: "METAL" },
      ] }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(new Request("http://localhost/api/market/symbols?q=OANDA%3AUS30"));
    const payload = await response.json() as { results: Array<{ providerId: string; ticker: string; productType: string; category: string; feedAvailable: boolean }> };
    expect(response.status).toBe(200);
    expect(payload.results).toEqual([expect.objectContaining({
      providerId: "oanda-v20", ticker: "US30_USD", productType: "cfd", category: "CFD", feedAvailable: true,
    })]);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("reports OANDA v20 as unconfigured when token or account ID is absent", async () => {
    const response = await GET(new Request("http://localhost/api/market/symbols?q=OANDA%3AUS30"));
    const payload = await response.json() as { results: unknown[]; unconfiguredProviders: string[] };
    expect(payload.results).toEqual([]);
    expect(payload.unconfiguredProviders).toContain("oanda-v20");
  });

  it("reports Capital.com as unconfigured when its broker credentials are absent", async () => {
    const response = await GET(new Request("http://localhost/api/market/symbols?q=CAPITAL.COM%3AAAPL"));
    const payload = await response.json() as { results: unknown[]; unconfiguredProviders: string[] };
    expect(payload.results).toEqual([]);
    expect(payload.unconfiguredProviders).toContain("capital-com");
  });

  it("reports Twelve Data as unconfigured when no server API key is present", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({}), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const response = await GET(new Request("http://localhost/api/market/symbols?q=AAPL"));
    const payload = await response.json() as { unconfiguredProviders: string[] };
    expect(payload.unconfiguredProviders).toContain("twelve-data");
    expect(fetchMock).not.toHaveBeenCalledWith(expect.stringContaining("twelvedata"));
  });

  it("keeps Twelve Data catalogue-only when its key lacks display entitlement", async () => {
    vi.stubEnv("TWELVE_DATA_API_KEY", "test-api-key");
    vi.stubEnv("TWELVE_DATA_DISPLAY_ENTITLEMENT", "non-display");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      status: "ok",
      data: [{ symbol: "QQQ", instrument_name: "Invesco QQQ Trust", exchange: "NASDAQ", currency: "USD", instrument_type: "ETF" }],
    }), { status: 200 })));
    const response = await GET(new Request("http://localhost/api/market/symbols?q=TWELVE-DATA%3AQQQ"));
    const payload = await response.json() as { results: Array<{ feedAvailable: boolean }>; unconfiguredProviders: string[] };
    expect(payload.results).toHaveLength(1);
    expect(payload.results[0]?.feedAvailable).toBe(false);
    expect(payload.unconfiguredProviders).toContain("twelve-data");
  });

  it("filters by exchange prefix and provider-native perpetual ticker", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      code: 0,
      data: [{ symbol: "BTC-USDT", asset: "BTC", currency: "USDT", status: 1 }],
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(new Request("http://localhost/api/market/symbols?q=bingx:btcusdt.p"));
    const payload = await response.json() as { results: Array<{ exchange: string; ticker: string }> };

    expect(response.status).toBe(200);
    expect(payload.results).toEqual([expect.objectContaining({ exchange: "BINGX", ticker: "BTCUSDT.P" })]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it("paginates a provider directory without dropping the remaining symbols", async () => {
    const contracts = Array.from({ length: 101 }, (_, index) => ({
      symbol: `ASSET${index}-USDT`,
      asset: `ASSET${index}`,
      currency: "USDT",
      status: 1,
    }));
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      code: 0,
      data: contracts,
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const firstPage = await GET(new Request("http://localhost/api/market/symbols?q=BINGX%3A"));
    const firstPayload = await firstPage.json() as { results: unknown[]; totalMatches: number; nextOffset: number | null };
    expect(firstPayload.results).toHaveLength(100);
    expect(firstPayload.totalMatches).toBe(101);
    expect(firstPayload.nextOffset).toBe(100);

    const secondPage = await GET(new Request("http://localhost/api/market/symbols?q=BINGX%3A&offset=100"));
    const secondPayload = await secondPage.json() as { results: unknown[]; totalMatches: number; nextOffset: number | null };
    expect(secondPayload.results).toHaveLength(1);
    expect(secondPayload.totalMatches).toBe(101);
    expect(secondPayload.nextOffset).toBeNull();
  });

  it("does not report Twelve Data configuration warnings for an explicitly filtered crypto exchange", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      code: 0,
      data: [{ symbol: "BTC-USDT", asset: "BTC", currency: "USDT", status: 1 }],
    }), { status: 200 })));
    const response = await GET(new Request("http://localhost/api/market/symbols?q=BINGX%3ABTC"));
    const payload = await response.json() as { unconfiguredProviders: string[] };
    expect(payload.unconfiguredProviders).toEqual([]);
  });

  it("discovers Alpha Vantage equities and ETFs only when explicitly provider-filtered", async () => {
    vi.stubEnv("ALPHA_VANTAGE_API_KEY", "test-alpha-key");
    vi.stubEnv("ALPHA_VANTAGE_USAGE", "personal");
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      expect(url.searchParams.get("apikey")).toBe("test-alpha-key");
      expect(url.searchParams.get("function")).toBe("SYMBOL_SEARCH");
      return new Response(JSON.stringify({
        bestMatches: [
          { "1. symbol": "SPY", "2. name": "SPDR S&P 500 ETF Trust", "3. type": "ETF", "4. region": "United States", "8. currency": "USD" },
          { "1. symbol": "AAPL", "2. name": "Apple Inc.", "3. type": "Equity", "4. region": "United States", "8. currency": "USD" },
          { "1. symbol": "SPY", "2. name": "Not an equity", "3. type": "Digital Currency", "4. region": "United States", "8. currency": "USD" },
        ],
      }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(new Request("http://localhost/api/market/symbols?q=ALPHA-VANTAGE%3ASPY"));
    const payload = await response.json() as {
      results: Array<{ providerId: string; ticker: string; marketRegion?: string; productType: string; feedAvailable: boolean; feedLabel: string }>;
      unconfiguredProviders: string[];
    };
    expect(response.status).toBe(200);
    expect(payload.results).toEqual([
      expect.objectContaining({
        providerId: "alpha-vantage",
        ticker: "SPY",
        marketRegion: "United States",
        productType: "etf",
        feedAvailable: true,
        feedLabel: "EOD",
      }),
    ]);
    expect(payload.unconfiguredProviders).toEqual([]);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("discovers explicitly prefixed Alpha Vantage Forex pairs without spending symbol-search quota", async () => {
    vi.stubEnv("ALPHA_VANTAGE_API_KEY", "test-alpha-key");
    vi.stubEnv("ALPHA_VANTAGE_USAGE", "personal");
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({}), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const response = await GET(new Request("http://localhost/api/market/symbols?q=ALPHA-VANTAGE%3AEURUSD"));
    const payload = await response.json() as { results: Array<{ providerId: string; ticker: string; baseAsset: string; quoteAsset: string; productType: string; feedLabel: string; feedAvailable: boolean }> };
    expect(response.status).toBe(200);
    expect(payload.results).toEqual([expect.objectContaining({
      providerId: "alpha-vantage", ticker: "EURUSD", baseAsset: "EUR", quoteAsset: "USD",
      productType: "forex", feedLabel: "PERIODIC", feedAvailable: true,
    })]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports Alpha Vantage as unconfigured only when its provider prefix is requested", async () => {
    const response = await GET(new Request("http://localhost/api/market/symbols?q=ALPHA-VANTAGE%3ASPY"));
    const payload = await response.json() as { results: unknown[]; unconfiguredProviders: string[] };
    expect(payload.results).toEqual([]);
    expect(payload.unconfiguredProviders).toContain("alpha-vantage");
  });

  it("keeps Alpha Vantage results catalogue-only without the personal-use declaration", async () => {
    vi.stubEnv("ALPHA_VANTAGE_API_KEY", "test-alpha-key");
    vi.stubEnv("ALPHA_VANTAGE_USAGE", "commercial");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
      bestMatches: [{ "1. symbol": "SPY", "2. name": "SPDR S&P 500 ETF Trust", "3. type": "ETF", "4. region": "United States", "8. currency": "USD" }],
    }), { status: 200 })));
    const response = await GET(new Request("http://localhost/api/market/symbols?q=ALPHA-VANTAGE%3ASPY"));
    const payload = await response.json() as { results: Array<{ feedAvailable: boolean }>; unconfiguredProviders: string[] };
    expect(payload.results[0]?.feedAvailable).toBe(false);
    expect(payload.unconfiguredProviders).toContain("alpha-vantage");
  });

  it("does not spend Alpha Vantage search quota on unfiltered symbol searches", async () => {
    vi.stubEnv("ALPHA_VANTAGE_API_KEY", "test-alpha-key");
    vi.stubEnv("ALPHA_VANTAGE_USAGE", "personal");
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ bestMatches: [] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await GET(new Request("http://localhost/api/market/symbols?q=AAPL"));
    expect(fetchMock).not.toHaveBeenCalledWith(expect.stringContaining("alphavantage.co"));
  });

  it("reports a provider outage without fabricating directory entries", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("upstream unavailable", { status: 503 })));
    const response = await GET(new Request("http://localhost/api/market/symbols?q=BINGX%3ABTC"));
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({
      error: "All selected provider symbol directories are temporarily unavailable",
      unavailableProviders: ["bingx-spot", "bingx-swap"],
    });
  });

});
