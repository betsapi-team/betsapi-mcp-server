import test from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerTools } from "../src/tools/register.js";

test("MCP client discovers and invokes registered BetsAPI tools over an in-memory transport", async () => {
  const calls: Array<{ path: string; params: Record<string, unknown> }> = [];
  const fakeClient = {
    async get(path: string, params: Record<string, unknown>) {
      calls.push({ path, params });
      if (path === "/v2/event/odds") throw new Error("simulated provider failure");
      return {
        data: { success: 1, results: [{ id: "event-123" }] },
        rateLimit: { limit: "3600", remaining: "3599", reset: "123456" },
      };
    },
  } as never;

  const server = new McpServer({ name: "betsapi-mcp-test", version: "0.1.0" });
  registerTools(server, fakeClient);
  const client = new Client({ name: "test-client", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);

    const { tools } = await client.listTools();
    assert.deepEqual(tools.map((tool) => tool.name).sort(), [
      "get_ended_events",
      "get_event_history",
      "get_event_odds",
      "get_inplay_events",
      "get_upcoming_events",
    ]);

    const result = await client.callTool({
      name: "get_inplay_events",
      arguments: { sport_id: 1 },
    });

    assert.equal(result.isError, undefined);
    assert.equal((result.content[0] as { text: string }).text.includes('"event-123"'), true);
    assert.deepEqual(calls, [{ path: "/v3/events/inplay", params: { sport_id: 1, league_id: undefined } }]);

    const failed = await client.callTool({
      name: "get_event_odds",
      arguments: { event_id: "event-123" },
    });
    assert.equal(failed.isError, true);
    assert.equal((failed.content[0] as { text: string }).text.includes("simulated provider failure"), true);

    const invalid = await client.callTool({
      name: "get_inplay_events",
      arguments: { sport_id: 0 },
    });
    assert.equal(invalid.isError, true);
  } finally {
    await client.close();
    await server.close();
  }
});
