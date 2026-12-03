import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import {
  handleMcpMessage,
  isMcpAuthorized,
  isMcpOriginAllowed,
  MCP_PROTOCOL_VERSION,
  type JsonRpcRequest,
} from "@/lib/mcp";

export const dynamic = "force-dynamic";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Mcp-Session-Id, MCP-Protocol-Version",
  "Access-Control-Expose-Headers": "Mcp-Session-Id",
};

function cors(response: NextResponse): NextResponse {
  for (const [key, value] of Object.entries(CORS_HEADERS)) response.headers.set(key, value);
  return response;
}

function refused(): NextResponse {
  return cors(
    NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32001, message: "Unauthorized: a valid bearer token is required" },
      },
      { status: 401, headers: { "WWW-Authenticate": 'Bearer realm="shorts-flow"' } },
    ),
  );
}

/** Discovery document for clients that expect a GET on the endpoint. */
export async function GET() {
  return cors(
    NextResponse.json({
      name: "shorts-flow",
      protocolVersion: MCP_PROTOCOL_VERSION,
      transport: "streamable-http",
      auth: env.mcpToken ? "bearer" : "none",
      endpoint: "/api/mcp",
    }),
  );
}

export async function OPTIONS() {
  return cors(new NextResponse(null, { status: 204 }));
}

/** Single JSON-RPC message or a batch of them (Streamable HTTP). */
export async function POST(request: NextRequest) {
  if (!isMcpOriginAllowed(request.headers.get("origin"))) {
    return cors(NextResponse.json({ error: "Origin not allowed" }, { status: 403 }));
  }
  if (!isMcpAuthorized(request.headers.get("authorization"))) return refused();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return cors(
      NextResponse.json(
        { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } },
        { status: 400 },
      ),
    );
  }

  const messages = Array.isArray(body) ? (body as JsonRpcRequest[]) : [body as JsonRpcRequest];
  const responses = [];
  for (const message of messages) {
    const response = await handleMcpMessage(message);
    if (response) responses.push(response);
  }

  if (responses.length === 0) {
    return cors(new NextResponse(null, { status: 202 }));
  }
  const payload = Array.isArray(body) ? responses : responses[0];
  return cors(NextResponse.json(payload));
}

/** Stateless server: no session to delete. */
export async function DELETE() {
  return cors(new NextResponse(null, { status: 204 }));
}
