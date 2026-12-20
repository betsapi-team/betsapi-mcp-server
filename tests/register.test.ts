import test from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerTools } from "../src/tools/register.js";

type RegisteredTool = {
  description: string;
  schema: Record<string, z.ZodTypeAny>;
  handler: (args: Record<string, unknown>) => Promise<unknown>;
};

function createHarness() {
  const tools = new Map<string, RegisteredTool>();
  const calls: Array<{ path: string; params: Record<string, unknown> }> = [];
  const fakeServer = {
    tool(name: string, description: string, schema: Record<string, z.ZodTypeAny>, handler: RegisteredTool["handler"]) {
      tools.set(name, { description, schema, handler });
    },
  } as unknown as McpServer;
  const fakeClient = {
    async get(path: string, params: Record<string, unknown>) {
      calls.push({ path, params });
      return { data: { success: 1 }, rateLimit: { limit: null, remaining: null, reset: null } };
    },
  } as never;
  registerTools(fakeServer, fakeClient);
  return { tools, calls };
}

test("registers the five documented BetsAPI tools", () => {
  const { tools } = createHarness();
  assert.deepEqual([...tools.keys()], [
    "get_inplay_events",
    "get_upcoming_events",
    "get_ended_events",
    "get_event_odds",
    "get_event_history",
  ]);
});

test("requires a positive sport_id for in-play events", () => {
  const { tools } = createHarness();
  const tool = tools.get("get_inplay_events")!;
  const schema = z.object(tool.schema);
  assert.equal(schema.safeParse({ sport_id: 1 }).success, true);
  assert.equal(schema.safeParse({ sport_id: 0 }).success, false);
  assert.equal(schema.safeParse({}).success, false);
});

test("validates YYYYMMDD dates and page bounds for event lists", () => {
  const { tools } = createHarness();
  const schema = z.object(tools.get("get_upcoming_events")!.schema);
  assert.equal(schema.safeParse({ sport_id: 1, day: "20261218", page: 100 }).success, true);
  assert.equal(schema.safeParse({ sport_id: 1, day: "2026-12-18" }).success, false);
  assert.equal(schema.safeParse({ sport_id: 1, page: 101 }).success, false);
});

test("does not expose skip_esports until the official value format is documented", () => {
  const { tools } = createHarness();
  const schema = z.object(tools.get("get_upcoming_events")!.schema);
  assert.equal(Object.hasOwn(schema.shape, "skip_esports"), false);
  assert.equal(Object.hasOwn(z.object(tools.get("get_ended_events")!.schema).shape, "skip_esports"), false);
});

test("routes event odds and history requests to their documented endpoints", async () => {
  const { tools, calls } = createHarness();
  await tools.get("get_event_odds")!.handler({ event_id: "123", odds_market: "1" });
  await tools.get("get_event_history")!.handler({ event_id: "123", qty: 5 });
  assert.deepEqual(calls, [
    { path: "/v2/event/odds", params: { event_id: "123", source: undefined, since_time: undefined, odds_market: "1" } },
    { path: "/v1/event/history", params: { event_id: "123", qty: 5 } },
  ]);
});
