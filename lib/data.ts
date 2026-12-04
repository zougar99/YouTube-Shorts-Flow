import { env } from "./env";
import { schedulerStatus } from "./scheduler";
import { getActiveAiConnection, getSettings, listActivity, listIdeas, listPlans } from "./store";
import { peekTools } from "./tools";
import type {
  ActivityEntry,
  AnalyticsPoint,
  AuthMode,
  ChannelSummary,
  ClipPlan,
  PlanStatus,
  Settings,
  ToolsStatus,
  VideoStats,
  VideoSummary,
} from "./types";
import {
  fetchAnalytics,
  fetchChannelSummary,
  fetchUploads,
  fetchVideoStats,
  getAuthMode,
  googleErrorMessage,
  hasOAuthConfig,
} from "./youtube";

const ALL_STATUSES: PlanStatus[] = [
  "draft",
  "approved",
  "downloading",
  "cutting",
  "ready",
  "publishing",
  "published",
  "failed",
];

export function countByStatus(plans: ClipPlan[]): Record<PlanStatus, number> {
  const counts = Object.fromEntries(ALL_STATUSES.map((status) => [status, 0])) as Record<
    PlanStatus,
    number
  >;
  for (const plan of plans) counts[plan.status] += 1;
  return counts;
}

export interface StatusPayload {
  mode: AuthMode;
  connected: boolean;
  channel: ChannelSummary | null;
  env: {
    enableClipDownload: boolean;
    enableAutoPublish: boolean;
    hasOAuthConfig: boolean;
    hasApiKey: boolean;
    passwordProtected: boolean;
    dataDir: string;
  };
  tools: ToolsStatus | null;
  scheduler: Settings["scheduler"] & {
    running: boolean;
    lastTickAt?: string;
    lastError?: string;
  };
  counts: Record<PlanStatus, number>;
  ai: {
    configured: boolean;
    provider?: string;
    model?: string;
    devAgent: boolean;
    mcpToken: boolean;
  };
  ideas: { inbox: number; total: number };
}

export async function loadStatus(): Promise<StatusPayload> {
  const [mode, settings, plans, aiConnection, ideas] = await Promise.all([
    getAuthMode(),
    getSettings(),
    listPlans(),
    getActiveAiConnection(),
    listIdeas(),
  ]);
  let channel: ChannelSummary | null = null;
  try {
    // In demo mode this returns the built-in sample channel.
    channel = await fetchChannelSummary();
  } catch {
    channel = null;
  }
  return {
    mode,
    connected: mode === "oauth",
    channel,
    env: {
      enableClipDownload: env.enableClipDownload,
      enableAutoPublish: env.enableAutoPublish,
      hasOAuthConfig: hasOAuthConfig(),
      hasApiKey: Boolean(env.youtubeApiKey),
      passwordProtected: Boolean(env.appPassword),
      dataDir: env.dataDir,
    },
    tools: peekTools(),
    scheduler: { ...settings.scheduler, ...schedulerStatus() },
    counts: countByStatus(plans),
    ai: {
      configured: Boolean(aiConnection),
      provider: aiConnection?.name,
      model: aiConnection?.model,
      devAgent: env.enableDevAgent,
      mcpToken: Boolean(env.mcpToken),
    },
    ideas: {
      inbox: ideas.filter((idea) => idea.status === "inbox").length,
      total: ideas.length,
    },
  };
}

export interface DashboardData {
  status: StatusPayload;
  plans: ClipPlan[];
  activity: ActivityEntry[];
  hasDemo: boolean;
  /** Daily channel views for the last 28 days (empty when analytics are unavailable). */
  views: { available: boolean; reason?: string; series: AnalyticsPoint[] };
}

export async function loadDashboard(): Promise<DashboardData> {
  const [status, plans, activity, views] = await Promise.all([
    loadStatus(),
    listPlans(),
    listActivity(12),
    fetchAnalytics(28),
  ]);
  return { status, plans, activity, hasDemo: plans.some((plan) => plan.demo), views };
}

export interface ChannelData {
  mode: AuthMode;
  channel: ChannelSummary | null;
  videos: VideoSummary[];
  error?: string;
}

export async function loadChannelData(limit = 50): Promise<ChannelData> {
  const mode = await getAuthMode();
  try {
    const [channel, videos] = await Promise.all([fetchChannelSummary(), fetchUploads(limit)]);
    return { mode, channel, videos };
  } catch (error) {
    return { mode, channel: null, videos: [], error: googleErrorMessage(error) };
  }
}

export interface AnalyticsData {
  mode: AuthMode;
  channel: ChannelSummary | null;
  analytics: { available: boolean; reason?: string; series: AnalyticsPoint[] };
  topVideos: VideoSummary[];
  published: { plan: ClipPlan; stats?: VideoStats }[];
  totals: { views: number; likes: number; comments: number; count: number };
}

export async function loadAnalyticsData(): Promise<AnalyticsData> {
  const mode = await getAuthMode();
  const plans = await listPlans();
  const publishedPlans = plans.filter((plan) => plan.published);

  const [channelResult, uploadsResult, analyticsResult] = await Promise.all([
    fetchChannelSummary().catch(() => null),
    fetchUploads(50).catch(() => [] as VideoSummary[]),
    fetchAnalytics(28),
  ]);

  let stats: Record<string, VideoStats> = {};
  try {
    stats = await fetchVideoStats(publishedPlans.map((plan) => plan.published?.videoId ?? ""));
  } catch {
    stats = {};
  }

  const published = publishedPlans.map((plan) => ({
    plan,
    stats: plan.published ? stats[plan.published.videoId] : undefined,
  }));

  const totals = published.reduce(
    (accumulator, item) => ({
      views: accumulator.views + (item.stats?.views ?? 0),
      likes: accumulator.likes + (item.stats?.likes ?? 0),
      comments: accumulator.comments + (item.stats?.comments ?? 0),
      count: accumulator.count + 1,
    }),
    { views: 0, likes: 0, comments: 0, count: 0 },
  );

  const topVideos = [...uploadsResult]
    .sort((a, b) => b.views - a.views)
    .slice(0, 8);

  return {
    mode,
    channel: channelResult,
    analytics: analyticsResult,
    topVideos,
    published,
    totals,
  };
}
