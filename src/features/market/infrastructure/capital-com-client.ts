import { MarketDataProviderApiError } from "./public-market-data-utils";

export interface CapitalComCredentials {
  apiKey: string;
  identifier: string;
  password: string;
  environment: "demo" | "live";
}

export interface CapitalComSession {
  cst: string;
  securityToken: string;
}

export type CapitalComFetcher = typeof fetch;

export function createCapitalComClient(
  credentials: CapitalComCredentials,
  fetcher: CapitalComFetcher = fetch,
) {
  const baseUrl = credentials.environment === "demo"
    ? "https://demo-api-capital.backend-capital.com"
    : "https://api-capital.backend-capital.com";
  let cachedSession: CapitalComSession | null = null;
  let sessionExpiresAt = 0;
  let sessionPromise: Promise<CapitalComSession> | null = null;

  async function createSession(): Promise<CapitalComSession> {
    let response: Response;
    try {
      response = await fetcher(`${baseUrl}/api/v1/session`, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json", "X-CAP-API-KEY": credentials.apiKey },
        body: JSON.stringify({ identifier: credentials.identifier, password: credentials.password, encryptedPassword: false }),
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      });
    } catch {
      throw new MarketDataProviderApiError("Unable to establish a Capital.com API session");
    }
    if (!response.ok) {
      throw new MarketDataProviderApiError(`Capital.com session request returned HTTP ${response.status}`, response.status);
    }
    const cst = response.headers.get("CST");
    const securityToken = response.headers.get("X-SECURITY-TOKEN");
    if (!cst || !securityToken) {
      throw new MarketDataProviderApiError("Capital.com session response omitted authentication tokens");
    }
    return { cst, securityToken };
  }

  async function getSession(forceRefresh = false): Promise<CapitalComSession> {
    if (forceRefresh) {
      cachedSession = null;
      sessionExpiresAt = 0;
      sessionPromise = null;
    }
    if (cachedSession && Date.now() < sessionExpiresAt) return cachedSession;
    if (!sessionPromise) {
      sessionPromise = createSession().then((session) => {
        cachedSession = session;
        // Capital.com sessions expire after 10 minutes of inactivity; refresh conservatively.
        sessionExpiresAt = Date.now() + 8 * 60 * 1_000;
        return session;
      }).finally(() => {
        sessionPromise = null;
      });
    }
    return sessionPromise;
  }

  async function request(path: string, retry = true): Promise<unknown> {
    const session = await getSession();
    let response: Response;
    try {
      response = await fetcher(`${baseUrl}${path}`, {
        method: "GET",
        headers: { Accept: "application/json", CST: session.cst, "X-SECURITY-TOKEN": session.securityToken },
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      });
    } catch {
      throw new MarketDataProviderApiError("Unable to reach the Capital.com market data API");
    }
    if ((response.status === 401 || response.status === 403) && retry) {
      const currentSession = await getSession();
      if (currentSession.cst === session.cst && currentSession.securityToken === session.securityToken) {
        await getSession(true);
      }
      return request(path, false);
    }
    if (!response.ok) {
      throw new MarketDataProviderApiError(`Capital.com API returned HTTP ${response.status}`, response.status, response.headers.get("retry-after"));
    }
    try {
      return await response.json() as unknown;
    } catch {
      throw new MarketDataProviderApiError("Capital.com returned an unreadable JSON response");
    }
  }

  return { request, getSession, ping: () => request("/api/v1/ping") };
}

type CapitalComClient = ReturnType<typeof createCapitalComClient>;
let sharedClient: { credentials: CapitalComCredentials; fetcher: CapitalComFetcher; client: CapitalComClient } | null = null;

export function getSharedCapitalComClient(
  credentials: CapitalComCredentials,
  fetcher: CapitalComFetcher = fetch,
): CapitalComClient {
  if (!sharedClient ||
    sharedClient.credentials.apiKey !== credentials.apiKey ||
    sharedClient.credentials.identifier !== credentials.identifier ||
    sharedClient.credentials.password !== credentials.password ||
    sharedClient.credentials.environment !== credentials.environment ||
    sharedClient.fetcher !== fetcher) {
    sharedClient = { credentials, fetcher, client: createCapitalComClient(credentials, fetcher) };
  }
  return sharedClient.client;
}

export function getCapitalComCredentials(
  env: NodeJS.ProcessEnv = process.env,
): CapitalComCredentials | null {
  const apiKey = env.CAPITAL_COM_API_KEY;
  const identifier = env.CAPITAL_COM_IDENTIFIER;
  const password = env.CAPITAL_COM_PASSWORD;
  if (!apiKey || !identifier || !password) return null;
  return {
    apiKey,
    identifier,
    password,
    environment: env.CAPITAL_COM_ENVIRONMENT === "live" ? "live" : "demo",
  };
}


export async function searchCapitalComMarkets(term: string): Promise<unknown> {
  const credentials = getCapitalComCredentials();
  if (!credentials) return { markets: [] };
  const client = getSharedCapitalComClient(credentials);
  const params = new URLSearchParams({ searchTerm: term });
  return client.request(`/api/v1/markets?${params.toString()}`);
}
