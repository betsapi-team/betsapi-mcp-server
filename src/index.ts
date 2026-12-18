import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { BetsApiClient } from "./client/betsapi.js";
import { registerTools } from "./tools/register.js";

async function main() {
  const client = new BetsApiClient();
  const server = new McpServer({ name: "betsapi-mcp-server", version: "0.1.0" });
  registerTools(server, client);
  await server.connect(new StdioServerTransport());
}

main().catch((error: unknown) => {
  // Keep stdout clean: MCP stdio transport uses it for protocol messages.
  console.error("BetsAPI MCP server failed to start:", error);
  process.exit(1);
});
