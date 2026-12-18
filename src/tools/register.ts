import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { BetsApiClient, BetsApiError } from "../client/betsapi.js";

const optionalPositiveInt = z.number().int().positive().optional();
const commonEventFilters = {
  sport_id: z.number().int().positive().describe("BetsAPI sport ID (required)."),
  league_id: optionalPositiveInt.describe("Optional BetsAPI league ID."),
  team_id: optionalPositiveInt.describe("Optional BetsAPI team ID."),
  cc: z.string().min(2).max(3).optional().describe("Optional country code."),
  day: z.string().regex(/^\\d{8}$/).optional().describe("Optional date in YYYYMMDD format."),
  skip_esports: z.boolean().optional().describe("Whether to exclude esports events, if supported by the endpoint."),
  page: z.number().int().min(1).max(100).optional().describe("Page number, maximum 100."),
};

function output(data: unknown, rateLimit?: {limit: string | null; remaining: string | null; reset: string | null}) {
  return { content: [{ type: "text" as const, text: JSON.stringify({ data, rate_limit: rateLimit }, null, 2) }] };
}
function errorOutput(error: unknown) {
  const details = error instanceof BetsApiError
    ? { error: error.message, http_status: error.status, details: error.responseBody }
    : { error: error instanceof Error ? error.message : "Unknown error" };
  return { content: [{ type: "text" as const, text: JSON.stringify(details, null, 2) }], isError: true };
}
async function request(client: BetsApiClient, path: string, params: Record<string, string | number | boolean | undefined>) {
  return client.get(path, params);
}

export function registerTools(server: McpServer, client: BetsApiClient) {
  server.tool("get_inplay_events", "Get currently in-play events for a BetsAPI sport. Requires Events API access.",
    { sport_id: z.number().int().positive().describe("BetsAPI sport ID."), league_id: optionalPositiveInt },
    async ({ sport_id, league_id }) => {
      try { const r = await request(client, "/v3/events/inplay", { sport_id, league_id }); return output(r.data, r.rateLimit); }
      catch (e) { return errorOutput(e); }
    });

  server.tool("get_upcoming_events", "Get upcoming fixtures with optional league, team, country, date, esports, and page filters.",
    commonEventFilters, async (args) => {
      try { const r = await request(client, "/v3/events/upcoming", args); return output(r.data, r.rateLimit); }
      catch (e) { return errorOutput(e); }
    });

  server.tool("get_ended_events", "Get ended events and results. Optional day filter uses YYYYMMDD.",
    commonEventFilters, async (args) => {
      try { const r = await request(client, "/v3/events/ended", args); return output(r.data, r.rateLimit); }
      catch (e) { return errorOutput(e); }
    });

  server.tool("get_event_odds", "Get odds for one event. odds_market is the market ID only, without the sport prefix.",
    {
      event_id: z.union([z.string(), z.number()]).describe("BetsAPI event ID."),
      source: z.string().optional().describe("Optional bookmaker/source identifier."),
      since_time: z.number().int().optional().describe("Optional Unix timestamp filter."),
      odds_market: z.string().optional().describe("Optional market ID without sport ID prefix; e.g. 1 for football 1X2."),
    }, async ({ event_id, source, since_time, odds_market }) => {
      try { const r = await request(client, "/v2/event/odds", { event_id, source, since_time, odds_market }); return output(r.data, r.rateLimit); }
      catch (e) { return errorOutput(e); }
    });

  server.tool("get_event_history", "Get recent previous-match history associated with an event. This is team match history, not historical odds.",
    {
      event_id: z.union([z.string(), z.number()]).describe("BetsAPI event ID."),
      qty: z.number().int().min(1).max(20).optional().describe("Number of history entries, 1–20; defaults to 10."),
    }, async ({ event_id, qty }) => {
      try { const r = await request(client, "/v1/event/history", { event_id, qty }); return output(r.data, r.rateLimit); }
      catch (e) { return errorOutput(e); }
    });
}
