#!/usr/bin/env node
/**
 * Listorama Cinema Equipment Lists — Open-Source MCP Stdio Server & Remote Bridge.
 * Zero external runtime dependencies (Node.js >= 20 ESM).
 * Docs: https://getlistorama.com/mcp/
 */
import readline from "node:readline";

function safeHttpsUrl(raw, fallback) {
  try {
    const u = new URL(raw || fallback);
    if (u.protocol !== "https:") throw new Error("Only https:// endpoints are allowed");
    return u.toString();
  } catch {
    return fallback;
  }
}

const SERVER_INFO = { name: "listorama-mcp", version: "1.0.0" };
const REMOTE_MCP_URL = safeHttpsUrl(process.env.LISTORAMA_MCP_URL, "https://mcp.cinecyclop.fr/mcp");

const TOOLS = [
  {
    name: "listorama_info",
    description:
      "Fetch live public Listorama metadata, catalog size, platforms, and OpenAPI/MCP links from getlistorama.com.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "listorama_catalog_info",
    description:
      "Fetch the public cinema equipment catalog summary from getlistorama.com/api/v1/catalog, optionally filtering by keyword.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Optional keyword filter on the returned catalog overview." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "set_power_calculator",
    description:
      "Calculate film set electrical load (single-phase 230V/120V or 3-phase 400V amps per phase) and recommended generator kVA with 30% headroom.",
    inputSchema: {
      type: "object",
      properties: {
        total_watts: { type: "number", minimum: 0, description: "Total fixture load in watts." },
        voltage: { type: "number", default: 230, description: "Line voltage (230V EU single-phase, 400V EU 3-phase, or 120V US)." },
        three_phase: { type: "boolean", default: true, description: "True for balanced 3-phase 400V, false for single-phase." },
        power_factor: { type: "number", minimum: 0.5, maximum: 1.0, default: 0.95, description: "Power factor (default 0.95 for modern LED/HMI)." },
      },
      required: ["total_watts"],
      additionalProperties: false,
    },
  },
  {
    name: "listorama_remote_mcp",
    description:
      "Forward a tool call to the authenticated remote Listorama Streamable HTTP MCP endpoint (requires LISTORAMA_API_KEY env var).",
    inputSchema: {
      type: "object",
      properties: {
        tool_name: { type: "string", description: "Remote Listorama MCP tool name (e.g. cinecyclop_search, dmx_generate_patch)." },
        arguments: { type: "object", description: "JSON arguments for the remote tool.", default: {} },
      },
      required: ["tool_name"],
      additionalProperties: false,
    },
  },
];

async function handleToolCall(name, args = {}) {
  if (name === "listorama_info") {
    const res = await fetch("https://getlistorama.com/api/v1/info", {
      signal: AbortSignal.timeout(15000),
      headers: { "User-Agent": "listorama-mcp/1.0.0" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} fetching getlistorama.com/api/v1/info`);
    const data = await res.json();
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  }

  if (name === "listorama_catalog_info") {
    const res = await fetch("https://getlistorama.com/api/v1/catalog", {
      signal: AbortSignal.timeout(15000),
      headers: { "User-Agent": "listorama-mcp/1.0.0" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} fetching getlistorama.com/api/v1/catalog`);
    const data = await res.json();
    if (args.query && Array.isArray(data.categories)) {
      const q = String(args.query).toLowerCase();
      data.filtered_categories = data.categories.filter((c) => JSON.stringify(c).toLowerCase().includes(q));
    }
    return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
  }

  if (name === "set_power_calculator") {
    const watts = Number(args.total_watts);
    const threePhase = args.three_phase !== false;
    const voltage = Number(args.voltage ?? (threePhase ? 400 : 230));
    const pf = Math.min(1, Math.max(0.5, Number(args.power_factor ?? 0.95) || 0.95));
    if (!Number.isFinite(voltage) || voltage <= 0) throw new Error("voltage must be > 0");
    const amps = threePhase
      ? watts / (Math.sqrt(3) * voltage * pf)
      : watts / (voltage * pf);
    const kva = (watts / pf) / 1000;
    const recommendedGenKva = Math.ceil(kva * 1.3);
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              total_watts: watts,
              total_kw: Number((watts / 1000).toFixed(2)),
              three_phase: threePhase,
              voltage,
              power_factor: pf,
              amps_per_phase: Number(amps.toFixed(1)),
              apparent_power_kva: Number(kva.toFixed(2)),
              recommended_generator_kva_with_30pct_margin: recommendedGenKva,
            },
            null,
            2
          ),
        },
      ],
    };
  }

  if (name === "listorama_remote_mcp") {
    const apiKey = process.env.LISTORAMA_API_KEY;
    if (!apiKey) {
      return {
        isError: true,
        content: [
          {
            type: "text",
            text: "LISTORAMA_API_KEY is not set. Create an API key or connect via OAuth per https://getlistorama.com/mcp/.",
          },
        ],
      };
    }
    const res = await fetch(REMOTE_MCP_URL, {
      method: "POST",
      signal: AbortSignal.timeout(15000),
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: args.tool_name, arguments: args.arguments || {} },
      }),
    });
    const text = await res.text();
    return {
      isError: !res.ok,
      content: [{ type: "text", text }],
    };
  }

  throw new Error(`Unknown tool: ${name}`);
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + "\n");
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req;
  try {
    req = JSON.parse(trimmed);
  } catch {
    return;
  }
  const { id, method, params } = req;
  if (method === "notifications/initialized" || id === undefined) return;

  try {
    if (method === "initialize") {
      send({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: params?.protocolVersion || "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
        },
      });
    } else if (method === "ping") {
      send({ jsonrpc: "2.0", id, result: {} });
    } else if (method === "tools/list") {
      send({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
    } else if (method === "tools/call") {
      const result = await handleToolCall(params?.name, params?.arguments || {});
      send({ jsonrpc: "2.0", id, result });
    } else {
      send({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } });
    }
  } catch (err) {
    send({
      jsonrpc: "2.0",
      id,
      error: { code: -32603, message: err instanceof Error ? err.message : String(err) },
    });
  }
});
