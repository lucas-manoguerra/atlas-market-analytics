import { NextResponse } from "next/server";
import { isMarketProductType, isMarketSymbol } from "@/features/market/domain/market.types";
import type { MarketStreamRequest } from "@/features/market/infrastructure/market-stream";
import { createMarketStreamResponse, createMultiMarketStreamResponse } from "@/features/market/infrastructure/market-stream";
import type { CryptoStreamingProviderId } from "@/features/market/infrastructure/exchange-market-stream";
import { getCapitalComCredentials } from "@/features/market/infrastructure/capital-com-client";
import { getOandaV20Credentials } from "@/features/market/infrastructure/oanda-v20-client";

export function GET(request: Request): Response {
  const origin = request.headers.get("origin");
  const requestHost = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (origin && requestHost) {
    try {
      if (new URL(origin).host !== requestHost) {
        return NextResponse.json({ error: "Market streams must be opened from the application origin" }, { status: 403 });
      }
    } catch {
      return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
    }
  }

  const { searchParams } = new URL(request.url);
  const providersParam = searchParams.get("providers");
  if (providersParam) {
    const productType = searchParams.get("productType");
    const baseAsset = searchParams.get("baseAsset")?.toUpperCase() ?? "";
    const quoteAsset = searchParams.get("quoteAsset")?.toUpperCase() ?? "";
    const allowedProviders: readonly CryptoStreamingProviderId[] = productType === "spot"
      ? quoteAsset === "USDT" || quoteAsset === "USDC"
        ? ["binance-spot", "bybit-spot", "okx-spot", "bingx-spot"]
        : quoteAsset === "FDUSD" ? ["binance-spot"]
          : quoteAsset === "EUR" || quoteAsset === "BTC" ? ["okx-spot"] : []
      : productType === "perpetual"
        ? quoteAsset === "USDC"
          ? ["binance-usdm-futures", "bybit-linear", "bingx-swap", "bitunix-futures"]
          : quoteAsset === "USDT" ? ["binance-usdm-futures", "bybit-linear", "okx-swap", "bingx-swap", "bitunix-futures"] : []
        : [];
    const providers = [...new Set(providersParam.split(","))];
    if (!allowedProviders.length || !/^[A-Z0-9]{2,20}$/.test(baseAsset) || !/^(USDT|USDC|FDUSD|EUR|BTC)$/.test(quoteAsset) ||
      providers.length === 0 || providers.length > 5 || providers.some((provider) => !allowedProviders.includes(provider as CryptoStreamingProviderId))) {
      return NextResponse.json({ error: "Invalid public exchange market stream subscription" }, { status: 400 });
    }
    const subscriptions: MarketStreamRequest[] = providers.map((provider) => {
      const providerId = provider as CryptoStreamingProviderId;
      const pair = `${baseAsset}-${quoteAsset}`;
      const symbol = providerId.startsWith("okx-")
        ? productType === "perpetual" ? `${pair}-SWAP` : pair
        : providerId === "bybit-linear" && quoteAsset === "USDC"
          ? `${baseAsset}PERP`
          : providerId.startsWith("bingx-") ? pair : `${baseAsset}${quoteAsset}`;
      return { providerId, productType: productType as "spot" | "perpetual", symbol };
    });
    return createMultiMarketStreamResponse(subscriptions);
  }

  const providerId = searchParams.get("provider");
  const productType = searchParams.get("productType");
  const symbol = searchParams.get("providerSymbol") ?? searchParams.get("symbol");

  if (providerId !== "capital-com" && providerId !== "oanda-v20") {
    return NextResponse.json({ error: "Streaming is only available for Capital.com and OANDA v20" }, { status: 400 });
  }
  if (productType !== "cfd" || !isMarketProductType(productType)) {
    return NextResponse.json({ error: "Streaming requires a CFD instrument" }, { status: 400 });
  }
  if (!isMarketSymbol(symbol) || !/^[A-Z0-9][A-Z0-9._-]{0,59}$/.test(symbol)) {
    return NextResponse.json({ error: "Unsupported provider-native CFD symbol" }, { status: 400 });
  }

  const credentialsAvailable = providerId === "capital-com"
    ? Boolean(getCapitalComCredentials())
    : Boolean(getOandaV20Credentials());
  if (!credentialsAvailable) {
    return NextResponse.json({ error: `${providerId} streaming is not configured on the server` }, { status: 503 });
  }

  const streamRequest: MarketStreamRequest = { providerId, productType, symbol };
  return createMarketStreamResponse(streamRequest);
}
