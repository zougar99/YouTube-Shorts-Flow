import fs from "node:fs";
import { google, type Auth, type youtube_v3 } from "googleapis";
import { cached, invalidateCache } from "./cache";
import { demoAnalytics, demoChannel, demoStats, demoVideos } from "./demo";
import { env } from "./env";
import { parseIsoDuration } from "./format";
import { demoRetention } from "./highlights";
import { getSettings, getTokens, saveTokens } from "./store";
import type {
  AnalyticsPoint,
  AuthMode,
  ChannelSummary,
  Privacy,
  RetentionPoint,
  VideoStats,
  VideoSummary,
} from "./types";

/**
 * Thin wrapper around the YouTube Data API v3 + YouTube Analytics API.
 *
 * Three modes:
 *   - "oauth": a connected channel (read + upload + analytics)
 *   - "apikey": read-only analysis of a channel id (no upload, no analytics)
 *   - "demo":  no credentials, built-in sample data
 */

export const YOUTUBE_SCOPES = [
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/yt-analytics.readonly",
];

const CACHE_TTL_MS = 60_000;

export function hasOAuthConfig(): boolean {
  return Boolean(env.googleClientId && env.googleClientSecret);
}

export function createOAuthClient(redirectUri?: string): Auth.OAuth2Client {
  return new google.auth.OAuth2(
    env.googleClientId,
    env.googleClientSecret,
    redirectUri || env.googleRedirectUri || undefined,
  );
}

/** GOOGLE_REDIRECT_URI when set, otherwise <origin>/api/youtube/callback. */
export function resolveRedirectUri(requestUrl: string): string {
  if (env.googleRedirectUri) return env.googleRedirectUri;
  return new URL("/api/youtube/callback", requestUrl).toString();
}

export function buildAuthUrl(redirectUri: string, state: string): string {
  return createOAuthClient(redirectUri).generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: true,
    scope: YOUTUBE_SCOPES,
    state,
  });
}

export async function exchangeCode(code: string, redirectUri: string): Promise<void> {
  const { tokens } = await createOAuthClient(redirectUri).getToken(code);
  await saveTokens(tokens);
  invalidateCache("yt:");
}

export async function disconnect(): Promise<void> {
  const tokens = await getTokens();
  if (tokens?.access_token) {
    try {
      await createOAuthClient().revokeToken(tokens.access_token);
    } catch {
      // Revoking is best-effort: the local tokens are removed either way.
    }
  }
  invalidateCache("yt:");
}

export async function getAuthMode(): Promise<AuthMode> {
  if (hasOAuthConfig() && (await getTokens())) return "oauth";
  const settings = await getSettings();
  if (env.youtubeApiKey && settings.channelId.trim()) return "apikey";
  return "demo";
}

async function getOAuthClient(): Promise<Auth.OAuth2Client | null> {
  const tokens = await getTokens();
  if (!tokens || !hasOAuthConfig()) return null;
  const client = createOAuthClient();
  client.setCredentials(tokens);
  client.on("tokens", (fresh) => {
    void saveTokens(fresh);
  });
  return client;
}

async function getYouTubeClient(requireOAuth = false): Promise<youtube_v3.Youtube> {
  const oauth = await getOAuthClient();
  if (oauth) return google.youtube({ version: "v3", auth: oauth });
  if (requireOAuth) {
    throw new Error("YouTube is not connected. Connect your channel in Settings first.");
  }
  if (env.youtubeApiKey) return google.youtube({ version: "v3", auth: env.youtubeApiKey });
  throw new Error("YouTube is not configured (missing OAuth tokens and YOUTUBE_API_KEY).");
}

/** Extracts a readable message from a googleapis / gaxios error. */
export function googleErrorMessage(error: unknown): string {
  if (typeof error !== "object" || error === null) return String(error);
  const candidate = error as {
    response?: { data?: { error?: { message?: string } | string } };
    errors?: { message?: string }[];
    message?: string;
  };
  const dataError = candidate.response?.data?.error;
  if (typeof dataError === "string") return dataError;
  if (dataError?.message) return dataError.message;
  if (candidate.errors?.[0]?.message) return candidate.errors[0].message;
  return candidate.message ?? "Unknown error";
}

/** Accepts a channel id, a @handle or a channel URL. */
export function parseChannelRef(input: string): { id?: string; handle?: string } {
  const trimmed = input.trim();
  if (!trimmed) return {};
  if (/^UC[\w-]{22}$/.test(trimmed)) return { id: trimmed };
  if (trimmed.startsWith("@")) return { handle: trimmed };
  try {
    const url = new URL(trimmed);
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts[0] === "channel" && parts[1]) return { id: parts[1] };
    if (parts[0]?.startsWith("@")) return { handle: parts[0] };
  } catch {
    // Not a URL: fall through and treat it as a handle.
  }
  return { handle: trimmed.startsWith("@") ? trimmed : `@${trimmed}` };
}

function daysSince(iso: string, now = new Date()): number {
  const published = new Date(iso).getTime();
  if (Number.isNaN(published)) return 1;
  return Math.max(1, Math.floor((now.getTime() - published) / 86_400_000));
}

function mapVideo(video: youtube_v3.Schema$Video, now = new Date()): VideoSummary {
  const durationSec = parseIsoDuration(video.contentDetails?.duration ?? "PT0S");
  const thumbnails = video.snippet?.thumbnails;
  const publishedAt = video.snippet?.publishedAt ?? now.toISOString();
  const views = Number(video.statistics?.viewCount ?? 0);
  return {
    id: video.id ?? "",
    title: video.snippet?.title ?? "Untitled",
    description: video.snippet?.description ?? "",
    thumbnail:
      thumbnails?.medium?.url ?? thumbnails?.high?.url ?? thumbnails?.default?.url ?? "",
    publishedAt,
    durationSec,
    views,
    likes: Number(video.statistics?.likeCount ?? 0),
    comments: Number(video.statistics?.commentCount ?? 0),
    isShort: durationSec > 0 && durationSec <= 180,
    url: `https://www.youtube.com/watch?v=${video.id ?? ""}`,
    viewsPerDay: Math.round(views / daysSince(publishedAt, now)),
  };
}

export async function fetchChannelSummary(): Promise<ChannelSummary | null> {
  const mode = await getAuthMode();
  if (mode === "demo") return demoChannel();

  return cached(`yt:channel:${mode}`, CACHE_TTL_MS, async () => {
    const youtube = await getYouTubeClient();
    const settings = await getSettings();
    const ref = mode === "oauth" ? {} : parseChannelRef(settings.channelId);
    const response = await youtube.channels.list({
      part: ["snippet", "statistics", "contentDetails"],
      ...(mode === "oauth"
        ? { mine: true }
        : ref.id
          ? { id: [ref.id] }
          : { forHandle: ref.handle }),
    });
    const channel = response.data.items?.[0];
    if (!channel) return null;
    return {
      id: channel.id ?? "",
      title: channel.snippet?.title ?? "Unknown channel",
      handle: channel.snippet?.customUrl ?? undefined,
      thumbnail: channel.snippet?.thumbnails?.default?.url ?? undefined,
      subscribers: Number(channel.statistics?.subscriberCount ?? 0),
      views: Number(channel.statistics?.viewCount ?? 0),
      videos: Number(channel.statistics?.videoCount ?? 0),
      uploadsPlaylistId: channel.contentDetails?.relatedPlaylists?.uploads ?? undefined,
    };
  });
}

export async function fetchUploads(limit = 50): Promise<VideoSummary[]> {
  const mode = await getAuthMode();
  if (mode === "demo") return demoVideos();

  return cached(`yt:uploads:${mode}:${limit}`, CACHE_TTL_MS, async () => {
    const youtube = await getYouTubeClient();
    const channel = await fetchChannelSummary();
    const playlistId = channel?.uploadsPlaylistId;
    if (!playlistId) return [];

    const ids: string[] = [];
    let pageToken: string | undefined;
    while (ids.length < limit) {
      const response = await youtube.playlistItems.list({
        part: ["contentDetails"],
        playlistId,
        maxResults: 50,
        pageToken,
      });
      for (const item of response.data.items ?? []) {
        const videoId = item.contentDetails?.videoId;
        if (videoId) ids.push(videoId);
      }
      pageToken = response.data.nextPageToken ?? undefined;
      if (!pageToken) break;
    }

    const wanted = ids.slice(0, limit);
    const videos: VideoSummary[] = [];
    for (let index = 0; index < wanted.length; index += 50) {
      const response = await youtube.videos.list({
        part: ["snippet", "contentDetails", "statistics"],
        id: wanted.slice(index, index + 50),
      });
      for (const video of response.data.items ?? []) videos.push(mapVideo(video));
    }
    return videos;
  });
}

export async function fetchVideoStats(videoIds: string[]): Promise<Record<string, VideoStats>> {
  const ids = [...new Set(videoIds.filter(Boolean))];
  if (ids.length === 0) return {};
  const mode = await getAuthMode();
  if (mode === "demo") return demoStats();

  return cached(`yt:stats:${mode}:${ids.join(",")}`, CACHE_TTL_MS, async () => {
    const youtube = await getYouTubeClient();
    const stats: Record<string, VideoStats> = {};
    for (let index = 0; index < ids.length; index += 50) {
      const response = await youtube.videos.list({
        part: ["statistics"],
        id: ids.slice(index, index + 50),
      });
      for (const video of response.data.items ?? []) {
        if (!video.id) continue;
        stats[video.id] = {
          views: Number(video.statistics?.viewCount ?? 0),
          likes: Number(video.statistics?.likeCount ?? 0),
          comments: Number(video.statistics?.commentCount ?? 0),
        };
      }
    }
    return stats;
  });
}

export interface AnalyticsResult {
  available: boolean;
  reason?: string;
  series: AnalyticsPoint[];
}

export async function fetchAnalytics(days = 28): Promise<AnalyticsResult> {
  const mode = await getAuthMode();
  if (mode === "demo") return { available: true, series: demoAnalytics(days) };
  if (mode !== "oauth") {
    return {
      available: false,
      reason: "Channel analytics require a connected YouTube account (OAuth).",
      series: [],
    };
  }

  return cached(`yt:analytics:${days}`, CACHE_TTL_MS, async () => {
    const oauth = await getOAuthClient();
    if (!oauth) {
      return { available: false, reason: "YouTube is not connected.", series: [] };
    }
    try {
      const analytics = google.youtubeAnalytics({ version: "v2", auth: oauth });
      const end = new Date();
      const start = new Date(end.getTime() - (days - 1) * 86_400_000);
      const response = await analytics.reports.query({
        ids: "channel==MINE",
        startDate: start.toISOString().slice(0, 10),
        endDate: end.toISOString().slice(0, 10),
        metrics: "views,estimatedMinutesWatched,subscribersGained",
        dimensions: "day",
        sort: "day",
      });
      const rows = response.data.rows ?? [];
      return {
        available: true,
        series: rows.map((row) => ({
          day: String(row[0] ?? ""),
          views: Number(row[1] ?? 0),
          watchMinutes: Math.round(Number(row[2] ?? 0)),
          subscribers: Number(row[3] ?? 0),
        })),
      };
    } catch (error) {
      return { available: false, reason: googleErrorMessage(error), series: [] };
    }
  });
}

export interface RetentionResult {
  available: boolean;
  reason?: string;
  points: RetentionPoint[];
}

/**
 * Audience retention of one video: how many viewers are still watching at
 * each position. Requires an OAuth-connected channel (Analytics API).
 */
export async function fetchRetention(videoId: string, days = 365): Promise<RetentionResult> {
  const mode = await getAuthMode();
  if (mode === "demo") return { available: true, points: demoRetention(videoId) };
  if (mode !== "oauth") {
    return {
      available: false,
      reason: "Audience retention requires a connected YouTube account (OAuth).",
      points: [],
    };
  }
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
    return { available: false, reason: "Invalid video id.", points: [] };
  }

  return cached(`yt:retention:${videoId}:${days}`, CACHE_TTL_MS, async () => {
    const oauth = await getOAuthClient();
    if (!oauth) return { available: false, reason: "YouTube is not connected.", points: [] };
    try {
      const analytics = google.youtubeAnalytics({ version: "v2", auth: oauth });
      const end = new Date();
      const start = new Date(end.getTime() - (days - 1) * 86_400_000);
      const response = await analytics.reports.query({
        ids: "channel==MINE",
        startDate: start.toISOString().slice(0, 10),
        endDate: end.toISOString().slice(0, 10),
        metrics: "audienceWatchRatio,relativeRetentionPerformance",
        dimensions: "elapsedVideoTimeRatio",
        filters: `video==${videoId}`,
        sort: "elapsedVideoTimeRatio",
        maxResults: 200,
      });
      const rows = response.data.rows ?? [];
      return {
        available: true,
        points: rows.map((row) => ({
          ratio: Number(row[0] ?? 0),
          watchRatio: Number(row[1] ?? 0),
          relative: Number(row[2] ?? 0),
        })),
      };
    } catch (error) {
      return { available: false, reason: googleErrorMessage(error), points: [] };
    }
  });
}

export interface UploadInput {
  filePath: string;
  title: string;
  description: string;
  tags: string[];
  privacy: Privacy;
}

export async function uploadClip(
  input: UploadInput,
  onProgress?: (fraction: number) => void,
): Promise<{ videoId: string; url: string }> {
  const youtube = await getYouTubeClient(true);
  const size = fs.statSync(input.filePath).size;
  const response = await youtube.videos.insert(
    {
      part: ["snippet", "status"],
      requestBody: {
        snippet: {
          title: input.title.slice(0, 100),
          description: input.description.slice(0, 5000),
          tags: input.tags,
          categoryId: "22",
        },
        status: {
          privacyStatus: input.privacy,
          selfDeclaredMadeForKids: false,
        },
      },
      media: {
        body: fs.createReadStream(input.filePath),
        mimeType: "video/mp4",
      },
    },
    {
      onUploadProgress: (event: { bytesRead?: number }) => {
        if (!onProgress) return;
        const bytesRead = Number(event?.bytesRead ?? 0);
        onProgress(size > 0 ? Math.min(1, bytesRead / size) : 0);
      },
    },
  );

  const videoId = response.data.id;
  if (!videoId) throw new Error("Upload finished but YouTube returned no video id");
  invalidateCache("yt:");
  return { videoId, url: `https://www.youtube.com/shorts/${videoId}` };
}
