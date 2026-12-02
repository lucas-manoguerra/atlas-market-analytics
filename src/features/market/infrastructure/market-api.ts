import { isMarketSnapshot, type MarketSnapshot } from "@/features/market/domain/market.types";

function readErrorMessage(payload: unknown): string | null {
  if (typeof payload !== "object" || payload === null) return null;
  const message = (payload as Record<string, unknown>).error;
  return typeof message === "string" ? message : null;
}

export async function fetchMarketSnapshot(url: string): Promise<MarketSnapshot> {
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  const payload: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(readErrorMessage(payload) ?? `Market data request failed with status ${response.status}`);
  }

  if (!isMarketSnapshot(payload)) throw new Error("Market data response has an invalid shape");

  return payload;
}
