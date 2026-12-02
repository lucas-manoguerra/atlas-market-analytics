import { NextResponse } from "next/server";
import { isMarketProductType, isMarketSymbol } from "@/features/market/domain/market.types";
import type { MarketStreamRequest } from "@/features/market/infrastructure/market-stream";
import { createMarketStreamResponse } from "@/features/market/infrastructure/market-stream";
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
