import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

test("the real stdio entry point starts and serves a tool call", { timeout: 20_000 }, async () => {
  const requests: URL[] = [];
  const mockApi = createServer((request, response) => {
    requests.push(new URL(request.url ?? "/", "http://127.0.0.1"));
    response.writeHead(200, { "content-type": "application/json", "X-RateLimit-Limit": "3600", "X-RateLimit-Remaining": "3599" });
    response.end(JSON.stringify({ success: 1, results: [{ id: "stdio-smoke-event" }] }));
  });

  await new Promise<void>((resolve, reject) => {
    mockApi.once("error", reject);
    mockApi.listen(0, "127.0.0.1", resolve);
  });

  const address = mockApi.address();
  assert.ok(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const env = Object.fromEntries(
    Object.entries(process.env).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
  );

  const client = new Client({ name: "betsapi-stdio-smoke-test", version: "1.0.0" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["--import", "tsx", "src/index.ts"],
    cwd: process.cwd(),
    env: { ...env, BETSAPI_TOKEN: "stdio-test-token", BETSAPI_BASE_URL: baseUrl },
    stderr: "pipe",
  });

  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    assert.equal(tools.length, 5);
    assert.ok(tools.some((tool) => tool.name === "get_inplay_events"));

    const result = await client.callTool({
      name: "get_inplay_events",
      arguments: { sport_id: 1 },
    });

    assert.equal(result.isError, undefined);
    assert.match((result.content[0] as { text: string }).text, /stdio-smoke-event/);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].pathname, "/v3/events/inplay");
    assert.equal(requests[0].searchParams.get("token"), "stdio-test-token");
    assert.equal(requests[0].searchParams.get("sport_id"), "1");
  } finally {
    await client.close();
    await new Promise<void>((resolve, reject) => {
      mockApi.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
