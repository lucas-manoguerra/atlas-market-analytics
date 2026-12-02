import { NextResponse } from "next/server";
import { isMarketProductType, isMarketSymbol, isTimeframe } from "@/features/market/domain/market.types";
import { getMarketDataProvider } from "@/features/market/infrastructure/provider-registry";
import { MarketDataProviderApiError } from "@/features/market/infrastructure/public-market-data-utils";

export async function GET(request: Request): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  const symbolParam = searchParams.get("symbol");
  const timeframeParam = searchParams.get("timeframe") ?? "1D";
  const providerId = searchParams.get("provider") ?? "mock";
  const exchange = searchParams.get("exchange") ?? undefined;
  const productTypeParam = searchParams.get("productType");
  const productType = productTypeParam && isMarketProductType(productTypeParam) ? productTypeParam : undefined;
  const name = searchParams.get("name") ?? undefined;
  const providerSymbol = searchParams.get("providerSymbol") ?? undefined;
  const marketRegion = searchParams.get("marketRegion") ?? undefined;
  const quoteCurrency = searchParams.get("quoteCurrency") ?? undefined;

  if (!isMarketSymbol(symbolParam)) {
    return NextResponse.json({ error: "Unsupported or missing market symbol" }, { status: 400 });
  }

  if (!isTimeframe(timeframeParam)) {
    return NextResponse.json({ error: "Unsupported timeframe" }, { status: 400 });
  }

  try {
    const provider = getMarketDataProvider(providerId);

    if (productTypeParam && !productType) {
      return NextResponse.json({ error: "Unsupported product type" }, { status: 400 });
    }
    if (marketRegion && marketRegion.length > 60) {
      return NextResponse.json({ error: "Market region is too long" }, { status: 400 });
    }
    if (quoteCurrency && !/^[A-Z]{3,5}$/.test(quoteCurrency)) {
      return NextResponse.json({ error: "Unsupported quote currency" }, { status: 400 });
    }

    const marketRequest = {
      symbol: symbolParam,
      timeframe: timeframeParam,
      ...(exchange ? { exchange } : {}),
      ...(productType ? { productType } : {}),
      ...(name ? { name } : {}),
      ...(providerSymbol ? { providerSymbol } : {}),
      ...(marketRegion ? { marketRegion } : {}),
      ...(quoteCurrency ? { quoteCurrency } : {}),
    };

    if (provider.supportsTimeframe && !provider.supportsTimeframe(timeframeParam)) {
      return NextResponse.json({ error: provider.displayName + " does not support the " + timeframeParam + " timeframe" }, { status: 422 });
    }
    if (provider.supportsSymbol ? !provider.supportsSymbol(marketRequest) : !provider.supportedSymbols.includes(symbolParam)) {
      return NextResponse.json(
        { error: `${provider.displayName} does not support ${symbolParam}` },
        { status: 422 },
      );
    }

    const snapshot = await provider.getSnapshot(marketRequest);

    return NextResponse.json({ ...snapshot, providerId: provider.id }, {
      headers: {
        "Cache-Control": "no-store, max-age=0",
        "X-Market-Data-Provider": provider.id,
      },
    });
  } catch (error: unknown) {
    if (error instanceof MarketDataProviderApiError) {
      const status = error.upstreamStatus === 429 || error.upstreamStatus === 418 || error.upstreamStatus === 503
        ? 503
        : error.upstreamStatus === 422
          ? 422
          : 502;
      const headers = error.retryAfter ? { "Retry-After": error.retryAfter } : undefined;

      return NextResponse.json({ error: error.message }, { status, headers });
    }

    const message = error instanceof Error ? error.message : "Unknown market data provider error";
    const status = error instanceof Error && "code" in error ? 400 : 502;

    return NextResponse.json({ error: message }, { status });
  }
}
