import { NextResponse } from "next/server";
import { isMarketSymbol, isTimeframe } from "@/features/market/domain/market.types";
import { BinanceSpotApiError } from "@/features/market/infrastructure/binance-spot-adapter";
import { getMarketDataProvider } from "@/features/market/infrastructure/provider-registry";

export async function GET(request: Request): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  const symbolParam = searchParams.get("symbol");
  const timeframeParam = searchParams.get("timeframe") ?? "1D";
  const providerId = searchParams.get("provider") ?? "mock";

  if (!isMarketSymbol(symbolParam)) {
    return NextResponse.json({ error: "Unsupported or missing market symbol" }, { status: 400 });
  }

  if (!isTimeframe(timeframeParam)) {
    return NextResponse.json({ error: "Unsupported timeframe" }, { status: 400 });
  }

  try {
    const provider = getMarketDataProvider(providerId);

    if (!provider.supportedSymbols.includes(symbolParam)) {
      return NextResponse.json(
        { error: `${provider.displayName} does not support ${symbolParam}` },
        { status: 422 },
      );
    }

    const snapshot = await provider.getSnapshot({
      symbol: symbolParam,
      timeframe: timeframeParam,
    });

    return NextResponse.json(snapshot, {
      headers: {
        "Cache-Control": "no-store, max-age=0",
        "X-Market-Data-Provider": provider.id,
      },
    });
  } catch (error: unknown) {
    if (error instanceof BinanceSpotApiError) {
      const message = error.message;
      const status = error.upstreamStatus === 429 || error.upstreamStatus === 418 ? 503 : 502;
      const headers = error.retryAfter ? { "Retry-After": error.retryAfter } : undefined;

      return NextResponse.json({ error: message }, { status, headers });
    }

    const message = error instanceof Error ? error.message : "Unknown market data provider error";
    const status = error instanceof Error && "code" in error ? 400 : 502;

    return NextResponse.json({ error: message }, { status });
  }
}
