# Listorama MCP Server (Film & TV Equipment Lists)

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-nolocome-glitch-listorama-mcp-a86b8cca/badge.svg)](https://www.tensorblock.co/mcp/servers/github-nolocome-glitch-listorama-mcp-a86b8cca)

Official Model Context Protocol (MCP) remote server documentation and configuration for **[Listorama](https://getlistorama.com/en/)** — cinema equipment list software for camera, lighting, and grip crews across iOS, iPad, Android, macOS, and Web.

## Remote MCP Endpoint

- **Streamable HTTP MCP URL**: `https://mcp.cinecyclop.fr/mcp`
- **OAuth Discovery (RFC 9728)**: `https://getlistorama.com/.well-known/oauth-protected-resource`
- **MCP Documentation**: `https://getlistorama.com/mcp/`
- **OpenAPI 3.1 Spec**: `https://getlistorama.com/openapi.json`

## Quick Setup (Claude Code / HTTP MCP Clients)

```bash
claude mcp add --transport http listorama https://mcp.cinecyclop.fr/mcp \
  --header "Authorization: Bearer $LISTORAMA_API_KEY"
```

OAuth account linking is also supported server-side for compatible MCP clients (`lists:read`, `catalog:read`, `lists:write`).

## Available Tools

- `cinecyclop_api_session` — Inspect authenticated account session and scopes
- `cinecyclop_search` — Search the 16,430+ cinema camera, lighting, and grip catalog
- `cinecyclop_parse_list` — Parse rental house quotes or raw gear text into structured items
- `cinecyclop_add_list_items` / `cinecyclop_upsert_list_items` — Build and update project equipment lists
- `dmx_modes` / `dmx_generate_patch` — Generate sequential 512-channel DMX patches (exportable to Lumographe JSON & Blackout CSV)

## Links

- Website: https://getlistorama.com/en/ (FR: https://getlistorama.com/)
- Free Film Equipment List Templates (PDF & CSV): https://getlistorama.com/en/templates/
- Free Film Set Power & 3-Phase Calculator: https://getlistorama.com/en/tools/set-power-calculator/
- Community: https://www.reddit.com/r/listorama/

## Run Locally (Stdio / Docker)

This repository includes a zero-dependency Node.js (>= 20) stdio MCP server (`src/index.js`) and `Dockerfile` that exposes public discovery/utility tools alongside an authenticated remote Streamable HTTP bridge:

```bash
# Run directly with Node.js (zero npm install required)
node src/index.js

# Or build & run with Docker
docker build -t listorama-mcp .
docker run -i --rm listorama-mcp
```
