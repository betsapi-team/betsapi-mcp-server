const DEFAULT_BASE_URL = "https://api.b365api.com";

export type BetsApiResult = {
  data: unknown;
  rateLimit: { limit: string | null; remaining: string | null; reset: string | null };
};

export class BetsApiError extends Error {
  constructor(message: string, public readonly status?: number, public readonly responseBody?: unknown) {
    super(message);
    this.name = "BetsApiError";
  }
}

export class BetsApiClient {
  private readonly token: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor() {
    const token = process.env.BETSAPI_TOKEN;
    if (!token) throw new Error("BETSAPI_TOKEN is required. Set it in your environment before starting the server.");
    this.token = token;
    this.baseUrl = (process.env.BETSAPI_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, "");
    const timeoutMs = Number(process.env.BETSAPI_TIMEOUT_MS || 15000);
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error("BETSAPI_TIMEOUT_MS must be a positive number.");
    this.timeoutMs = timeoutMs;
  }

  async get(path: string, params: Record<string, string | number | boolean | undefined>): Promise<BetsApiResult> {
    const url = new URL(`${this.baseUrl}/${path.replace(/^\/+/, "")}`);
    url.searchParams.set("token", this.token);
    for (const [key, value] of Object.entries(params)) {\n      if (key !== "token" && value !== undefined) url.searchParams.set(key, String(value));\n    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await fetch(url, { method: "GET", headers: { Accept: "application/json" }, signal: controller.signal });
      const raw = await response.text();
      let body: unknown;
      try { body = raw ? JSON.parse(raw) : null; }
      catch { throw new BetsApiError("BetsAPI returned a non-JSON response.", response.status, raw.slice(0, 1000)); }

      if (!response.ok) throw new BetsApiError(`BetsAPI HTTP request failed with status ${response.status}.`, response.status, body);
      if (body && typeof body === "object" && "success" in body && ((body as {success?: unknown}).success === 0 || (body as {success?: unknown}).success === false)) {
        throw new BetsApiError("BetsAPI reported an unsuccessful API response.", response.status, body);
      }
      return {
        data: body,
        rateLimit: {
          limit: response.headers.get("X-RateLimit-Limit"),
          remaining: response.headers.get("X-RateLimit-Remaining"),
          reset: response.headers.get("X-RateLimit-Reset"),
        },
      };
    } catch (error) {
      if (error instanceof BetsApiError) throw error;
      if (error instanceof Error && error.name === "AbortError") throw new BetsApiError(`BetsAPI request timed out after ${this.timeoutMs} ms.`);
      // Do not forward fetch error messages: they may contain the full URL, including the API token.
      throw new BetsApiError("BetsAPI network request failed.");
    } finally { clearTimeout(timeout); }
  }
}
