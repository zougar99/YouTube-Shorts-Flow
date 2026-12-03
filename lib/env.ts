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

  /** Optional password protecting the whole app (self-hosting). */
  appPassword: process.env.APP_PASSWORD ?? "",
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "",

  dailyPostLimit: int(process.env.DAILY_POST_LIMIT, 3),
  postHours: hours(process.env.POST_HOURS, [9, 12, 15, 18, 21]),
  timezone: process.env.APP_TIMEZONE || systemTimeZone(),
};

export type Env = typeof env;
