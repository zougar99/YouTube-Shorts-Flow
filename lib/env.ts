import path from "node:path";

function bool(value: string | undefined, fallback = false): boolean {
  if (value === undefined || value.trim() === "") return fallback;
  return ["1", "true", "yes", "on"].includes(value.trim().toLowerCase());
}

function int(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function hours(value: string | undefined, fallback: number[]): number[] {
  const parsed = (value ?? "")
    .split(",")
    .map((part) => Number.parseInt(part.trim(), 10))
    .filter((hour) => Number.isInteger(hour) && hour >= 0 && hour <= 23);
  return parsed.length > 0 ? parsed : fallback;
}

export function systemTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export const env = {
  dataDir: process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : path.join(process.cwd(), ".data"),

  googleClientId: process.env.GOOGLE_CLIENT_ID ?? "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
  googleRedirectUri: process.env.GOOGLE_REDIRECT_URI ?? "",
  youtubeApiKey: process.env.YOUTUBE_API_KEY ?? "",
  youtubeChannelId: process.env.YOUTUBE_CHANNEL_ID ?? "",

  /** Experimental: download a source video (yt-dlp) and cut it (ffmpeg). */
  enableClipDownload: bool(process.env.ENABLE_CLIP_DOWNLOAD),
  /** Allow the scheduler to publish automatically. */
  enableAutoPublish: bool(process.env.ENABLE_AUTO_PUBLISH),

  ytdlpPath: process.env.YTDLP_PATH ?? "",
  ffmpegPath: process.env.FFMPEG_PATH ?? "",
  fontPath: process.env.FONT_PATH ?? "",
  disableYtdlpPython: bool(process.env.DISABLE_YTDLP_PYTHON),
  disableNpxYtdlp: bool(process.env.DISABLE_NPX_YTDLP),
  /** Caption tracks downloaded with the source for word-level captions. */
  subtitleLangs: process.env.SUBTITLE_LANGS ?? "en.*,fr.*,ar.*,es.*",

  /** Optional password protecting the whole app (self-hosting). */
  appPassword: process.env.APP_PASSWORD ?? "",
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "",

  /** AI provider configured through the environment (optional). */
  aiKind: process.env.AI_KIND ?? "openai",
  aiBaseUrl: process.env.AI_BASE_URL ?? "",
  aiApiKey: process.env.AI_API_KEY ?? "",
  aiModel: process.env.AI_MODEL ?? "",

  /** Bearer token required by the MCP endpoint (optional). */
  mcpToken: process.env.MCP_TOKEN ?? "",
  /** Extra browser origins allowed to call the MCP endpoint, comma separated. */
  mcpAllowedOrigins: (process.env.MCP_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean),

  /** Run local coding agents (Claude Code, Codex, OpenCode) from the app. Off by default. */
  enableDevAgent: bool(process.env.ENABLE_DEV_AGENT),
  /** Optional custom agent: absolute command and extra arguments (the prompt is appended). */
  devAgentCommand: process.env.DEV_AGENT_COMMAND ?? "",
  devAgentArgs: (process.env.DEV_AGENT_ARGS ?? "")
    .split(" ")
    .map((value) => value.trim())
    .filter(Boolean),

  dailyPostLimit: int(process.env.DAILY_POST_LIMIT, 3),
  postHours: hours(process.env.POST_HOURS, [9, 12, 15, 18, 21]),
  timezone: process.env.APP_TIMEZONE || systemTimeZone(),
};

export type Env = typeof env;
