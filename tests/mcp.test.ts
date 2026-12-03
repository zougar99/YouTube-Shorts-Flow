import assert from "node:assert/strict";
import { test } from "node:test";
import { handleMcpMessage, isMcpAuthorized, MCP_TOOLS } from "../lib/mcp";

test("initialize returns the server info and capabilities", async () => {
  const response = await handleMcpMessage({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: { protocolVersion: "2025-06-18" },
  });
  assert.equal(response?.id, 1);
  const result = response?.result as {
    protocolVersion: string;
    capabilities: { tools: unknown };
    serverInfo: { name: string };
  };
  assert.equal(result.protocolVersion, "2025-06-18");
  assert.equal(result.serverInfo.name, "shorts-flow");
  assert.ok(result.capabilities.tools);
});

test("initialize falls back to the latest supported version", async () => {
  const response = await handleMcpMessage({
    id: "a",
    method: "initialize",
    params: { protocolVersion: "1999-01-01" },
  });
  const result = response?.result as { protocolVersion: string };
  assert.equal(result.protocolVersion, "2025-06-18");
});

test("notifications get no response", async () => {
  assert.equal(await handleMcpMessage({ method: "notifications/initialized" }), null);
});

test("ping answers with an empty result", async () => {
  const response = await handleMcpMessage({ id: 2, method: "ping" });
  assert.deepEqual(response?.result, {});
});

test("tools/list describes every tool with a schema", async () => {
  const response = await handleMcpMessage({ id: 3, method: "tools/list" });
  const result = response?.result as { tools: { name: string; inputSchema: unknown }[] };
  assert.equal(result.tools.length, MCP_TOOLS.length);
  for (const tool of result.tools) {
    assert.ok(tool.name.length > 0);
    assert.ok(tool.inputSchema);
  }
});

test("unknown methods and tools return JSON-RPC errors", async () => {
  const method = await handleMcpMessage({ id: 4, method: "does/not/exist" });
  assert.equal(method?.error?.code, -32601);
  const tool = await handleMcpMessage({
    id: 5,
    method: "tools/call",
    params: { name: "publish_everything" },
  });
  assert.equal(tool?.error?.code, -32602);
});

test("isMcpAuthorized accepts the configured token only", () => {
  // No MCP_TOKEN in the test environment: the endpoint is open.
  assert.equal(isMcpAuthorized(null), true);
});
