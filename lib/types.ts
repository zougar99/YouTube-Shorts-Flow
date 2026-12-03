export type PlanStatus =
  | "draft"
  | "approved"
  | "downloading"
  | "cutting"
  | "ready"
  | "publishing"
  | "published"
  | "failed";

export type Privacy = "private" | "unlisted" | "public";
export type FitMode = "crop" | "blur";
export type SourceType = "youtube" | "local";
export type LogLevel = "info" | "warn" | "error";
export type AuthMode = "demo" | "oauth" | "apikey";

/** Statuses that mean "a pipeline job is currently running for this plan". */
export const ACTIVE_STATUSES: readonly PlanStatus[] = [
  "downloading",
  "cutting",
  "publishing",
];

export interface PlanLog {
  at: string;
  level: LogLevel;
  message: string;
}

export interface PlanSource {
  type: SourceType;
  /** YouTube video id (11 chars) when type === "youtube". */
  videoId?: string;
  url?: string;
  /** Absolute path on the host when type === "local". */
  path?: string;
  title: string;
  thumbnail?: string;
  durationSec?: number;
}

export interface PlanClip {
  startSec: number;
  endSec: number;
  /** How a horizontal source is turned into a 9:16 frame. */
  fit: FitMode;
  title: string;
  description: string;
  tags: string[];
  privacy: Privacy;
  /** Optional text burned into the top of the clip. */
  caption: string;
}

export interface PlanOutput {
  file: string;
  poster?: string;
  sizeBytes: number;
  durationSec: number;
}

export interface PlanPublished {
  videoId: string;
  url: string;
  publishedAt: string;
}

export interface ClipPlan {
  id: string;
  createdAt: string;
  updatedAt: string;
  source: PlanSource;
  clip: PlanClip;
  /** The user confirmed they own (or are licensed for) the source content. */
  rightsConfirmed: boolean;
  status: PlanStatus;
  scheduledAt: string | null;
  output?: PlanOutput;
  published?: PlanPublished;
  error?: string;
  /** 0-100 progress of the running step. */
  progress?: number;
  logs: PlanLog[];
  /** True for plans created by the built-in demo data. */
  demo?: boolean;
}

export interface SchedulerSettings {
  enabled: boolean;
  dailyPostLimit: number;
  postHours: number[];
  timezone: string;
  minGapMinutes: number;
}

export interface DefaultsSettings {
  privacy: Privacy;
  clipSeconds: number;
  fit: FitMode;
}

export interface Settings {
  scheduler: SchedulerSettings;
  defaults: DefaultsSettings;
  /** Channel id used in read-only (API key) mode. */
  channelId: string;
}

export interface ActivityEntry {
  id: string;
  at: string;
  level: LogLevel;
  message: string;
  planId?: string;
}

export interface ChannelSummary {
  id: string;
  title: string;
  handle?: string;
  thumbnail?: string;
  subscribers: number;
  views: number;
  videos: number;
  uploadsPlaylistId?: string;
}

export interface VideoSummary {
  id: string;
  title: string;
  description: string;
  thumbnail: string;
  publishedAt: string;
  durationSec: number;
  views: number;
  likes: number;
  comments: number;
  /** Heuristic: videos of 3 minutes or less are treated as Shorts. */
  isShort: boolean;
  url: string;
  /** Views per day since publication — used for the "trend" sort. */
  viewsPerDay: number;
}

export interface AnalyticsPoint {
  day: string;
  views: number;
  watchMinutes: number;
  subscribers: number;
}

export interface VideoStats {
  views: number;
  likes: number;
  comments: number;
}

export interface ToolInfo {
  available: boolean;
  label: string;
  command: string;
  args: string[];
  version?: string;
  error?: string;
}

export interface ToolsStatus {
  ytdlp: ToolInfo;
  ffmpeg: ToolInfo;
  ffmpegDrawtext: boolean;
}
