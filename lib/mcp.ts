import { env } from "./env";
import { APP_NAME, APP_VERSION } from "./version";
import { fetchAnalytics, fetchChannelSummary, fetchUploads } from "./youtube";
import { getTools } from "./tools";
import { getSettings, listIdeas, listPlans } from "./store";
import { countByStatus } from "./data";
import type { ClipPlan, VideoSummary } from "./types";

/**
 * Model Context Protocol server (Streamable HTTP, JSON-RPC 2.0) exposing the
 * read-only state of Maqass to coding agents such as Claude Code, Codex
 * or OpenCode. Only safe operations are exposed: no publishing, no uploads,
 * no file writes.
 */

export const MCP_PROTOCOL_VERSION = "2025-06-18";
const SUPPORTED_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];

interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  run: (args: Record<string, unknown>) => Promise<unknown>;
}

function limit(value: unknown, fallback: number, max: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(max, Math.floor(parsed));
}

function planView(plan: ClipPlan) {
  return {
    id: plan.id,
    status: plan.status,
    title: plan.clip.title,
    scheduledAt: plan.scheduledAt,
    privacy: plan.clip.privacy,
    source: { title: plan.source.title, videoId: plan.source.videoId, type: plan.source.type },
    clip: { startSec: plan.clip.startSec, endSec: plan.clip.endSec, fit: plan.clip.fit },
    error: plan.error,
    demo: plan.demo ?? false,
    published: plan.published,
  };
}

function videoView(video: VideoSummary) {
  return {
    id: video.id,
    title: video.title,
    publishedAt: video.publishedAt,
    durationSec: video.durationSec,
    views: video.views,
    likes: video.likes,
    comments: video.comments,
    isShort: video.isShort,
    viewsPerDay: video.viewsPerDay,
    url: video.url,
  };
}

export const MCP_TOOLS: ToolDefinition[] = [
  {
    name: "get_channel",
    description: "Channel summary of the connected YouTube account (subscribers, views, videos).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => ({
      channel: await fetchChannelSummary().catch(() => null),
      note: "null means no channel is connected (demo mode).",
    }),
  },
  {
    name: "list_videos",
    description: "Recent uploads of the channel with views, likes, duration and a Shorts flag.",
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "integer", description: "Number of videos (1-50, default 20)." },
        shortsOnly: { type: "boolean", description: "Only return Shorts (3 minutes or less)." },
      },
      additionalProperties: false,
    },
    run: async (args) => {
      const videos = await fetchUploads(limit(args.limit, 20, 50)).catch(() => []);
      const shortsOnly = args.shortsOnly === true;
      return {
        count: videos.length,
        videos: videos.filter((video) => !shortsOnly || video.isShort).map(videoView),
      };
    },
  },
  {
    name: "get_analytics",
    description: "Daily views, watch minutes and subscribers gained for the last N days.",
    inputSchema: {
      type: "object",
      properties: { days: { type: "integer", description: "Window in days (1-90, default 28)." } },
      additionalProperties: false,
    },
    run: async (args) => {
      const analytics = await fetchAnalytics(limit(args.days, 28, 90));
      const totals = analytics.series.reduce(
        (sum, point) => ({
          views: sum.views + point.views,
          watchMinutes: sum.watchMinutes + point.watchMinutes,
          subscribers: sum.subscribers + point.subscribers,
        }),
        { views: 0, watchMinutes: 0, subscribers: 0 },
      );
      return { available: analytics.available, totals, series: analytics.series };
    },
  },
  {
    name: "list_plans",
    description: "Clip plans in the pipeline (draft, approved, ready, published, failed…).",
    inputSchema: {
      type: "object",
      properties: {
        status: { type: "string", description: "Optional status filter, e.g. ready or failed." },
      },
      additionalProperties: false,
    },
    run: async (args) => {
      const plans = await listPlans();
      const status = typeof args.status === "string" ? args.status : "";
      const filtered = status ? plans.filter((plan) => plan.status === status) : plans;
      return { count: filtered.length, counts: countByStatus(plans), plans: filtered.map(planView) };
    },
  },
  {
    name: "get_settings",
    description: "Scheduler and default settings (post hours, daily limit, minimum gap, timezone).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => getSettings(),
  },
  {
    name: "list_ideas",
    description:
      "Ideas written by the user in the Ideas page, with the suggestions they were mixed with.",
    inputSchema: {
      type: "object",
      properties: {
        status: {
          type: "string",
          description: "Optional status filter: inbox, planned, doing, done or dropped.",
        },
      },
      additionalProperties: false,
    },
    run: async (args) => {
      const ideas = await listIdeas();
      const status = typeof args.status === "string" ? args.status : "";
      const filtered = status ? ideas.filter((idea) => idea.status === status) : ideas;
      return {
        count: filtered.length,
        ideas: filtered.map((idea) => ({
          id: idea.id,
          title: idea.title,
          notes: idea.notes,
          category: idea.category,
          impact: idea.impact,
          status: idea.status,
          mixes: idea.mixes.map((mix) => ({ title: mix.title, rationale: mix.rationale })),
        })),
      };
    },
  },
  {
    name: "get_status",
    description: "Health of the app: data mode, pipeline tools (yt-dlp, ffmpeg) and environment flags.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => ({
      tools: await getTools(),
      flags: {
        enableClipDownload: env.enableClipDownload,
        enableAutoPublish: env.enableAutoPublish,
        passwordProtected: Boolean(env.appPassword),
      },
    }),
  },
];

export interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

function ok(id: string | number | null, result: unknown): JsonRpcResponse {
  return { jsonrpc: "2.0", id, result };
}

function fail(id: string | number | null, code: number, message: string): JsonRpcResponse {
  return { jsonrpc: "2.0", id, error: { code, message } };
}

function toolContent(value: unknown) {
  return { content: [{ type: "text", text: JSON.stringify(value, null, 2) }] };
}

/** Handles one JSON-RPC message. Returns null for notifications. */
export async function handleMcpMessage(message: JsonRpcRequest): Promise<JsonRpcResponse | null> {
  const id = message.id ?? null;
  const method = message.method ?? "";
  const params = message.params ?? {};

  switch (method) {
    case "initialize":
      return ok(id, {
        protocolVersion: SUPPORTED_VERSIONS.includes(String(params.protocolVersion ?? ""))
          ? String(params.protocolVersion)
          : MCP_PROTOCOL_VERSION,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: APP_NAME, version: APP_VERSION },
        instructions:
          "Read-only access to a YouTube channel, its analytics and the Shorts pipeline of Maqass.",
      });
    case "notifications/initialized":
    case "notifications/cancelled":
      return null;
    case "ping":
      return ok(id, {});
    case "tools/list":
      return ok(id, {
        tools: MCP_TOOLS.map((tool) => ({
          name: tool.name,
          description: tool.description,
          inputSchema: tool.inputSchema,
        })),
      });
    case "tools/call": {
      const name = String(params.name ?? "");
      const tool = MCP_TOOLS.find((candidate) => candidate.name === name);
      if (!tool) return fail(id, -32602, `Unknown tool: ${name}`);
      const args =
        typeof params.arguments === "object" && params.arguments !== null
          ? (params.arguments as Record<string, unknown>)
          : {};
      try {
        return ok(id, toolContent(await tool.run(args)));
      } catch (error) {
        return ok(id, {
          isError: true,
          content: [
            { type: "text", text: error instanceof Error ? error.message : String(error) },
          ],
        });
      }
    }
    default:
      return fail(id, -32601, `Method not found: ${method}`);
  }
}

/** Checks the bearer token when MCP_TOKEN is configured. */
export function isMcpAuthorized(header: string | null): boolean {
  if (!env.mcpToken) return true;
  if (!header) return false;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() === env.mcpToken : false;
}

/** Browser origins allowed to call the MCP endpoint (same origin by default). */
export function isMcpOriginAllowed(origin: string | null): boolean {
  if (!origin) return true;
  if (env.mcpAllowedOrigins.includes("*")) return true;
  if (env.mcpAllowedOrigins.includes(origin)) return true;
  if (env.appUrl) {
    try {
      if (new URL(env.appUrl).origin === origin) return true;
    } catch {
      // Ignore an invalid APP_URL.
    }
  }
  return false;
}
