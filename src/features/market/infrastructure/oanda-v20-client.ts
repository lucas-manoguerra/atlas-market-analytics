import { MarketDataProviderApiError } from "./public-market-data-utils";

export interface OandaV20Credentials {
  apiToken: string;
  accountId: string;
  environment: "practice" | "live";
}

export type OandaV20Fetcher = typeof fetch;

export function createOandaV20Client(
  credentials: OandaV20Credentials,
  fetcher: OandaV20Fetcher = fetch,
) {
  const baseUrl = credentials.environment === "practice"
    ? "https://api-fxpractice.oanda.com"
    : "https://api-fxtrade.oanda.com";

  async function request(path: string): Promise<unknown> {
    let response: Response;
    try {
      response = await fetcher(`${baseUrl}${path}`, {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${credentials.apiToken}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      });
    } catch (error: unknown) {
      const message = error instanceof Error && error.name === "TimeoutError"
        ? "OANDA v20 market data request timed out"
        : "Unable to reach the OANDA v20 API";
      throw new MarketDataProviderApiError(message);
    }
    if (!response.ok) {
      throw new MarketDataProviderApiError(
        `OANDA v20 API returned HTTP ${response.status}`,
        response.status,
        response.headers.get("retry-after"),
      );
    }
    try {
      return await response.json() as unknown;
    } catch {
      throw new MarketDataProviderApiError("OANDA v20 returned an unreadable JSON response");
    }
  }

  function accountPath(path: string): string {
    return `/v3/accounts/${encodeURIComponent(credentials.accountId)}${path}`;
  }

  return { request, accountPath };
}

type OandaV20Client = ReturnType<typeof createOandaV20Client>;
let sharedClient: { credentials: OandaV20Credentials; fetcher: OandaV20Fetcher; client: OandaV20Client } | null = null;

export function getSharedOandaV20Client(
  credentials: OandaV20Credentials,
  fetcher: OandaV20Fetcher = fetch,
): OandaV20Client {
  if (!sharedClient ||
    sharedClient.credentials.apiToken !== credentials.apiToken ||
    sharedClient.credentials.accountId !== credentials.accountId ||
    sharedClient.credentials.environment !== credentials.environment ||
    sharedClient.fetcher !== fetcher) {
    sharedClient = { credentials, fetcher, client: createOandaV20Client(credentials, fetcher) };
  }
  return sharedClient.client;
}

export function getOandaV20Credentials(
  env: NodeJS.ProcessEnv = process.env,
): OandaV20Credentials | null {
  const apiToken = env.OANDA_API_TOKEN;
  const accountId = env.OANDA_ACCOUNT_ID;
  if (!apiToken || !accountId) return null;
  return {
    apiToken,
    accountId,
    environment: env.OANDA_ENVIRONMENT === "live" ? "live" : "practice",
  };
}

export async function searchOandaCfdInstruments(): Promise<unknown> {
  const credentials = getOandaV20Credentials();
  if (!credentials) return { instruments: [] };
  const client = getSharedOandaV20Client(credentials);
  return client.request(client.accountPath("/instruments"));
}
