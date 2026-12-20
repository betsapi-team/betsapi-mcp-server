# BetsAPI MCP Server

An open-source [Model Context Protocol (MCP)](https://modelcontextprotocol.io/) server that exposes selected BetsAPI sports-data endpoints as tools for AI assistants and MCP-compatible clients.

**Status: v0.1.0 — initial implementation.** Not yet a verified production release. A BetsAPI account, API token, and subscription access to the endpoints you call are required.

## Features

| MCP tool | BetsAPI endpoint | Description |
|---|---|---|
| `get_inplay_events` | `GET /v3/events/inplay` | Current in-play events |
| `get_upcoming_events` | `GET /v3/events/upcoming` | Upcoming fixtures |
| `get_ended_events` | `GET /v3/events/ended` | Ended events and results |
| `get_event_odds` | `GET /v2/event/odds` | Odds for a specified event |
| `get_event_history` | `GET /v1/event/history` | Recent previous-match history associated with an event |

The event-history tool returns team match history; it is **not** a historical-odds archive. Event odds coverage depends on the sport, market, source, and subscription. The Events API odds endpoint does not represent every bookmaker and every available market.

The official Upcoming Events and Ended Events documentation lists the optional `skip_esports` parameter but does not specify its accepted value format. This MCP server intentionally does not expose that parameter until its type and accepted values can be confirmed, rather than guessing a Boolean or string contract.

## Requirements

- Node.js 20 or later
- A BetsAPI API token
- Subscription access for the endpoints you intend to use

## Quick start

```bash
git clone https://github.com/betsapi-team/betsapi-mcp-server.git
cd betsapi-mcp-server
npm install
cp .env.example .env
```

Edit `.env` and set your token:

```dotenv
BETSAPI_TOKEN=your_real_token
BETSAPI_BASE_URL=https://api.b365api.com
```

Build and run:

```bash
npm run build
npm start
```

For local development, run `npm run dev`.

This server uses MCP stdio transport. Configure your MCP client to launch the built entry point and pass the token securely. Example generic configuration:

```json
{
  "mcpServers": {
    "betsapi": {
      "command": "node",
      "args": ["/absolute/path/to/betsapi-mcp-server/dist/index.js"],
      "env": {
        "BETSAPI_TOKEN": "YOUR_TOKEN"
      }
    }
  }
}
```

Do not commit `.env`, paste your token into issues, or expose it in screenshots or logs.

## Tool inputs

### get_inplay_events
- `sport_id` (required): BetsAPI sport ID
- `league_id` (optional): league ID

### get_upcoming_events / get_ended_events
- `sport_id` (required)
- `league_id`, `team_id`, `cc`, `day`, `page` (optional)
- `day`: `YYYYMMDD`
- `page`: 1–100

### get_event_odds
- `event_id` (required)
- `source`, `since_time`, `odds_market` (optional)
- `odds_market` is the market ID only, without the sport ID prefix. Football 1X2 is commonly represented by composite market key `1_1` in returned odds data; the request parameter is the market ID `1`.

### get_event_history
- `event_id` (required)
- `qty` (optional, 1–20; API default is 10)

## Configuration

| Variable | Required | Default | Description |
|---|---:|---|---|
| `BETSAPI_TOKEN` | Yes | — | BetsAPI API token |
| `BETSAPI_BASE_URL` | No | `https://api.b365api.com` | API base URL; `https://api.betsapi.com` may also be used |
| `BETSAPI_TIMEOUT_MS` | No | `15000` | Request timeout in milliseconds |

The token is added server-side and is never exposed as an MCP tool argument. When supplied by the API, the client returns `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `X-RateLimit-Reset` metadata.

## Development

Automated tests cover API client behavior (token handling, query construction, rate-limit headers, HTTP/API failures, malformed responses, request timeouts, and token redaction), tool registration and input validation, MCP protocol discovery/invocation over an in-memory transport, and end-to-end stdio process startup/tool invocation against a local mocked HTTP API. Tests use mocked provider responses and do not require a live BetsAPI token.

```bash
npm install
npm test
npm run typecheck
npm run build
```

## Documentation

- [BetsAPI API documentation](https://betsapi.com/docs)
- [Upcoming Events API](https://betsapi.com/docs/events/upcoming.html)
- [Ended Events API](https://betsapi.com/docs/events/ended.html)
- [Event Odds API](https://betsapi.com/docs/events/odds.html)
- [Event History API](https://betsapi.com/docs/events/history.html)
- [MCP documentation](https://modelcontextprotocol.io/docs)

## Disclaimer

This is an integration maintained in the BetsAPI organization. API availability, endpoint access, data coverage, and rate limits are controlled by BetsAPI and the user's subscription. Confirm current endpoint parameters and permissions in the official documentation before production use.

## License

MIT
