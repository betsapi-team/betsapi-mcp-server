import test from "node:test";
import assert from "node:assert/strict";
import { BetsApiClient, BetsApiError } from "../src/client/betsapi.js";

const originalFetch = globalThis.fetch;
const originalEnv = {
  token: process.env.BETSAPI_TOKEN,
  baseUrl: process.env.BETSAPI_BASE_URL,
  timeout: process.env.BETSAPI_TIMEOUT_MS,
};

function configure(overrides: Record<string, string | undefined> = {}) {
  process.env.BETSAPI_TOKEN = overrides.token ?? "test-secret-token";
  if (overrides.baseUrl === undefined) delete process.env.BETSAPI_BASE_URL;
  else process.env.BETSAPI_BASE_URL = overrides.baseUrl;
  if (overrides.timeout === undefined) delete process.env.BETSAPI_TIMEOUT_MS;
  else process.env.BETSAPI_TIMEOUT_MS = overrides.timeout;
}

test.afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalEnv.token === undefined) delete process.env.BETSAPI_TOKEN;
  else process.env.BETSAPI_TOKEN = originalEnv.token;
  if (originalEnv.baseUrl === undefined) delete process.env.BETSAPI_BASE_URL;
  else process.env.BETSAPI_BASE_URL = originalEnv.baseUrl;
  if (originalEnv.timeout === undefined) delete process.env.BETSAPI_TIMEOUT_MS;
  else process.env.BETSAPI_TIMEOUT_MS = originalEnv.timeout;
});

test("requires a BetsAPI token", () => {
  delete process.env.BETSAPI_TOKEN;
  assert.throws(() => new BetsApiClient(), /BETSAPI_TOKEN is required/);
});

test("sends token and query parameters and returns rate-limit headers", async () => {
  configure();
  let requestedUrl = "";
  globalThis.fetch = (async (input: string | URL | Request) => {
    requestedUrl = String(input);
    return new Response(JSON.stringify({ success: 1, results: [] }), {
      status: 200,
      headers: {
        "content-type": "application/json",
        "X-RateLimit-Limit": "3600",
        "X-RateLimit-Remaining": "3599",
        "X-RateLimit-Reset": "12345",
      },
    });
  }) as typeof fetch;

  const result = await new BetsApiClient().get("/v3/events/inplay", { sport_id: 1, optional: undefined, token: "attacker-controlled" });
  const url = new URL(requestedUrl);
  assert.equal(url.pathname, "/v3/events/inplay");
  assert.equal(url.searchParams.get("token"), "test-secret-token");
  assert.equal(url.searchParams.get("sport_id"), "1");
  assert.equal(url.searchParams.has("optional"), false);
  assert.deepEqual(result.data, { success: 1, results: [] });
  assert.deepEqual(result.rateLimit, { limit: "3600", remaining: "3599", reset: "12345" });
});

test("uses configured base URL and normalizes trailing slashes", async () => {
  configure({ baseUrl: "https://example.test/api///" });
  let requestedUrl = "";
  globalThis.fetch = (async (input: string | URL | Request) => {
    requestedUrl = String(input);
    return new Response("{}", { status: 200 });
  }) as typeof fetch;
  await new BetsApiClient().get("///v1/test", {});
  assert.equal(new URL(requestedUrl).origin, "https://example.test");
  assert.equal(new URL(requestedUrl).pathname, "/api/v1/test");
});

test("throws a structured error for non-2xx responses", async () => {
  configure();
  globalThis.fetch = (async () => new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 })) as typeof fetch;
  await assert.rejects(
    new BetsApiClient().get("/v3/events/inplay", { sport_id: 1 }),
    (error: unknown) => error instanceof BetsApiError && error.status === 401,
  );
});

test("throws when BetsAPI reports success false or zero", async (t) => {
  for (const success of [false, 0]) {
    await t.test(String(success), async () => {
      configure();
      globalThis.fetch = (async () => new Response(JSON.stringify({ success }), { status: 200 })) as typeof fetch;
      await assert.rejects(new BetsApiClient().get("/test", {}), /unsuccessful API response/);
    });
  }
});

test("rejects non-JSON responses", async () => {
  configure();
  globalThis.fetch = (async () => new Response("<html>error</html>", { status: 502 })) as typeof fetch;
  await assert.rejects(
    new BetsApiClient().get("/test", {}),
    (error: unknown) => error instanceof BetsApiError && /non-JSON/.test(error.message),
  );
});

test("aborts requests at the configured timeout", async () => {
  configure({ timeout: "5" });
  globalThis.fetch = ((_input: string | URL | Request, init?: RequestInit) => new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
  })) as typeof fetch;
  await assert.rejects(new BetsApiClient().get("/test", {}), /timed out after 5 ms/);
});

test("does not expose a token-bearing fetch error message", async () => {
  configure();
  globalThis.fetch = (async () => { throw new Error("request failed for https://host.test/?token=test-secret-token"); }) as typeof fetch;
  await assert.rejects(
    new BetsApiClient().get("/test", {}),
    (error: unknown) => error instanceof BetsApiError && !error.message.includes("test-secret-token"),
  );
});
