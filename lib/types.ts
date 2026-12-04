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
  /** Burn word-level captions (from the source captions, or from `script`). */
  subtitles?: boolean;
  /** Spoken text of the clip, used when the source has no captions. */
  script?: string;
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

export type CaptionPreset = "classic" | "bold" | "box" | "minimal";
export type CaptionPosition = "bottom" | "middle" | "top";

/** Look of the word-level captions burned into the clips. */
export interface CaptionSettings {
  preset: CaptionPreset;
  /** Font size at 1080x1920 (40-140). */
  fontSize: number;
  /** Words shown at the same time (1-6). */
  wordsPerLine: number;
  /** Colour of the word being spoken, "#RRGGBB". */
  highlight: string;
  position: CaptionPosition;
  uppercase: boolean;
}

export interface Settings {
  scheduler: SchedulerSettings;
  defaults: DefaultsSettings;
  captions: CaptionSettings;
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
  /** libass is available: word-level captions can be burned in. */
  ffmpegAss: boolean;
}

/* -------------------------------------------------------------------------- */
/* AI                                                                         */
/* -------------------------------------------------------------------------- */

/**
 * Wire protocol of an AI provider:
 *   - "openai":     OpenAI-compatible /chat/completions (OpenAI, OpenRouter, Groq,
 *                   Together, Mistral, DeepSeek, FreeLLMAPI, OpenCode Zen, Ollama…)
 *   - "anthropic":  Anthropic Messages API
 *   - "gemini":     Google Gemini generateContent API
 */
export type AiProviderKind = "openai" | "anthropic" | "gemini";

export interface AiConnection {
  id: string;
  name: string;
  kind: AiProviderKind;
  baseUrl: string;
  model: string;
  apiKey: string;
  createdAt: string;
  lastTestedAt?: string;
  lastTestOk?: boolean;
  lastError?: string;
  /** True for the connection built from environment variables. */
  fromEnv?: boolean;
}

export interface AiSettings {
  activeId: string | null;
  connections: AiConnection[];
}

export interface AiMetadata {
  titles: string[];
  description: string;
  tags: string[];
  caption: string;
}

export interface AiClipSuggestion {
  startSec: number;
  endSec: number;
  title: string;
  reason: string;
}

export interface AiChatMessage {
  role: "user" | "assistant";
  content: string;
}

/* -------------------------------------------------------------------------- */
/* Dev agents                                                                 */
/* -------------------------------------------------------------------------- */

export type AgentId = "claude" | "codex" | "opencode" | "custom";
export type AgentMode = "plan" | "edit";

export interface AgentInfo {
  id: AgentId;
  label: string;
  available: boolean;
  command: string;
  version?: string;
}

export interface AgentRun {
  id: string;
  agent: AgentId;
  mode: AgentMode;
  prompt: string;
  output: string;
  ok: boolean;
  code: number;
  startedAt: string;
  durationMs: number;
}

/* -------------------------------------------------------------------------- */
/* Audience retention                                                         */
/* -------------------------------------------------------------------------- */

export interface RetentionPoint {
  /** Position in the video, 0-1. */
  ratio: number;
  /** Fraction of viewers still watching at that position. */
  watchRatio: number;
  /** Performance compared with similar videos (1 = average). */
  relative: number;
}

export interface Highlight {
  startSec: number;
  endSec: number;
  /** Average watch ratio inside the window (0-1). */
  score: number;
  /** Difference with the average of the whole video. */
  lift: number;
}

/* -------------------------------------------------------------------------- */
/* Ideas                                                                      */
/* -------------------------------------------------------------------------- */

export type IdeaStatus = "inbox" | "planned" | "doing" | "done" | "dropped";
export type IdeaCategory = "content" | "workflow" | "analytics" | "ai" | "dev" | "other";
export type IdeaImpact = "low" | "medium" | "high";

/** A suggestion attached to an idea by the mixer (built-in backlog or the LLM). */
export interface IdeaMix {
  id: string;
  title: string;
  rationale: string;
  source: "backlog" | "ai";
}

export interface Idea {
  id: string;
  createdAt: string;
  updatedAt: string;
  title: string;
  notes: string;
  category: IdeaCategory;
  impact: IdeaImpact;
  status: IdeaStatus;
  /** "user": written by the user. "backlog": copied from the built-in suggestions. */
  source: "user" | "backlog";
  backlogId?: string;
  mixes: IdeaMix[];
}

export interface BacklogItem {
  id: string;
  title: string;
  description: string;
  category: IdeaCategory;
  effort: "S" | "M" | "L";
  impact: IdeaImpact;
  keywords: string[];
  /** Already implemented: shown in the list, never suggested by the mixer. */
  shipped?: boolean;
}
