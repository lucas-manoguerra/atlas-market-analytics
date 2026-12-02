import { isMarketSnapshot, type MarketSnapshot } from "@/features/market/domain/market.types";

export async function fetchMarketSnapshot(url: string): Promise<MarketSnapshot> {
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`Market data request failed with status ${response.status}`);

  const payload: unknown = await response.json();
  if (!isMarketSnapshot(payload)) throw new Error("Market data response has an invalid shape");

  return payload;
}
