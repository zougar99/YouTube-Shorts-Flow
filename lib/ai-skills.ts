import { AiError, chatCompletion, extractJson, type AiMessage } from "./ai";
import { countByStatus } from "./data";
import { formatDuration } from "./format";
import { getSettings, listPlans } from "./store";
import type {
  AiChatMessage,
  AiClipSuggestion,
  AiConnection,
  AiMetadata,
} from "./types";
import { fetchAnalytics, fetchChannelSummary, fetchUploads, getAuthMode } from "./youtube";

/**
 * The "skills" of the AI module: prompts with a strict JSON contract and
 * defensive parsing, so a sloppy model answer still yields usable data.
 */

const SYSTEM =
  "You are the content strategist of a YouTube creator. You write punchy, specific and honest " +
  "copy for YouTube Shorts. Never invent facts, numbers or names that are not in the input. " +
  "Answer with JSON only: no markdown, no code fences, no commentary.";

export const AI_LANGUAGES = [
  "English",
  "Français",
  "العربية",
  "Darija (Moroccan Arabic, Latin script)",
  "Español",
];

export interface VideoContext {
  title: string;
  description?: string;
  durationSec?: number;
  channelTitle?: string;
  /** Optional transcript or notes with timestamps. */
  transcript?: string;
  /** Output language of the generated text. */
  language?: string;
}

export interface ClipContext extends VideoContext {
  startSec: number;
  endSec: number;
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function cleanText(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

function asNumber(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));
  return Number.isFinite(parsed) ? parsed : null;
}

function contextBlock(context: VideoContext): string {
  const lines = [`Video title: ${context.title}`];
  if (context.channelTitle) lines.push(`Channel: ${context.channelTitle}`);
  if (context.durationSec) lines.push(`Video length: ${formatDuration(context.durationSec)}`);
  if (context.description?.trim()) {
    lines.push(`Video description: ${context.description.trim().slice(0, 1500)}`);
  }
  if (context.transcript?.trim()) {
    lines.push(`Transcript / notes:\n${context.transcript.trim().slice(0, 6000)}`);
  }
  return lines.join("\n");
}

/** Titles, description, tags and burned-in caption for one clip. */
export async function generateMetadata(
  connection: AiConnection,
  context: ClipContext,
): Promise<AiMetadata> {
  const language = context.language?.trim() || "English";
  const length = Math.max(1, Math.round(context.endSec - context.startSec));
  const prompt = [
    "Write the metadata of a YouTube Short cut from this video.",
    contextBlock(context),
    `Clip: ${formatDuration(context.startSec)} to ${formatDuration(context.endSec)} (${length} seconds).`,
    `Write every field in ${language}.`,
    'Return JSON only, with this exact shape: {"titles":["…","…","…","…","…"],"description":"…","tags":["…"],"caption":"…"}',
    "Rules:",
    "- titles: 5 distinct options, at most 90 characters each, no hashtags, no quotes, no numbering; a strong hook that the clip can actually deliver.",
    "- description: 1 to 3 short lines, optionally ending with 2 or 3 hashtags.",
    "- tags: 5 to 10 lowercase keywords without '#'.",
    "- caption: 2 to 6 words shown at the top of the clip, or an empty string.",
  ].join("\n");

  const text = await chatCompletion(
    connection,
    [
      { role: "system", content: SYSTEM },
      { role: "user", content: prompt },
    ],
    { temperature: 0.8, maxTokens: 900 },
  );

  const data = asRecord(extractJson(text));
  const titles = Array.isArray(data.titles)
    ? data.titles.map((title) => cleanText(title, 100)).filter(Boolean)
    : [];
  const tags = Array.isArray(data.tags)
    ? data.tags
        .map((tag) => cleanText(tag, 40).replace(/^#+/, "").toLowerCase())
        .filter(Boolean)
    : [];
  const description =
    typeof data.description === "string" ? data.description.trim().slice(0, 5000) : "";
  const caption = cleanText(data.caption, 120);

  if (titles.length === 0 && !description) {
    throw new AiError("The model returned no usable metadata");
  }
  return {
    titles: [...new Set(titles)].slice(0, 6),
    description,
    tags: [...new Set(tags)].slice(0, 12),
    caption,
  };
}

/** Moments of a long video that could work as standalone Shorts. */
export async function suggestClips(
  connection: AiConnection,
  context: VideoContext,
  count = 5,
): Promise<AiClipSuggestion[]> {
  const language = context.language?.trim() || "English";
  const duration = context.durationSec && context.durationSec > 0 ? context.durationSec : 600;
  const prompt = [
    `Suggest ${count} moments of this video that would work as standalone YouTube Shorts.`,
    contextBlock(context),
    `Write titles and reasons in ${language}.`,
    'Return JSON only, with this exact shape: {"clips":[{"startSec":0,"endSec":0,"title":"…","reason":"…"}]}',
    "Rules:",
    `- startSec and endSec are seconds in the source video: 0 <= startSec < endSec <= ${Math.round(duration)}.`,
    "- each clip is 15 to 60 seconds long and the clips do not overlap.",
    "- title: at most 90 characters, no hashtags.",
    "- reason: one short sentence explaining the hook.",
    "- if you only have the title and description (no transcript), say that the timing is an estimate in the reason.",
  ].join("\n");

  const text = await chatCompletion(
    connection,
    [
      { role: "system", content: SYSTEM },
      { role: "user", content: prompt },
    ],
    { temperature: 0.6, maxTokens: 1200 },
  );

  const data = asRecord(extractJson(text));
  const raw = Array.isArray(data.clips) ? data.clips : [];
  const clips: AiClipSuggestion[] = [];
  for (const item of raw) {
    const record = asRecord(item);
    let startSec = asNumber(record.startSec);
    let endSec = asNumber(record.endSec);
    if (startSec === null || endSec === null) continue;
    startSec = Math.max(0, Math.min(duration - 1, Math.round(startSec)));
    endSec = Math.max(startSec + 1, Math.min(duration, Math.round(endSec)));
    if (endSec - startSec < 5) continue;
    if (endSec - startSec > 180) endSec = startSec + 180;
    clips.push({
      startSec,
      endSec,
      title: cleanText(record.title, 100) || "Untitled clip",
      reason: cleanText(record.reason, 240),
    });
  }
  clips.sort((a, b) => a.startSec - b.startSec);
  if (clips.length === 0) throw new AiError("The model returned no usable clip");
  return clips.slice(0, Math.max(1, Math.min(10, count)));
}

/** Compact snapshot of the channel, the pipeline and the schedule for the analyst. */
export async function buildAnalystContext(): Promise<string> {
  const [mode, channel, uploads, plans, analytics, settings] = await Promise.all([
    getAuthMode(),
    fetchChannelSummary().catch(() => null),
    fetchUploads(30).catch(() => []),
    listPlans(),
    fetchAnalytics(28),
    getSettings(),
  ]);

  const lines: string[] = [];
  lines.push(`Data source: ${mode === "demo" ? "DEMO SAMPLE DATA (no channel connected)" : mode}`);
  lines.push(
    channel
      ? `Channel: ${channel.title} ${channel.handle ?? ""} — ${channel.subscribers} subscribers, ${channel.views} lifetime views, ${channel.videos} videos.`
      : "Channel: not available.",
  );

  const top = [...uploads].sort((a, b) => b.views - a.views).slice(0, 10);
  if (top.length > 0) {
    lines.push(
      "Top videos by views:\n" +
        top
          .map(
            (video) =>
              `- "${video.title}" | ${formatDuration(video.durationSec)} | ${video.views} views | ${video.viewsPerDay}/day | ${video.isShort ? "Short" : "long-form"} | published ${video.publishedAt.slice(0, 10)}`,
          )
          .join("\n"),
    );
  }

  if (analytics.available && analytics.series.length > 0) {
    const views = analytics.series.reduce((total, point) => total + point.views, 0);
    const subscribers = analytics.series.reduce((total, point) => total + point.subscribers, 0);
    const recent = analytics.series.slice(-7);
    const recentViews = recent.reduce((total, point) => total + point.views, 0);
    const previous = analytics.series.slice(-14, -7);
    const previousViews = previous.reduce((total, point) => total + point.views, 0);
    lines.push(
      `Last ${analytics.series.length} days: ${views} views, ${subscribers} subscribers gained. ` +
        `Last 7 days: ${recentViews} views vs ${previousViews} the 7 days before.`,
    );
  }

  const counts = countByStatus(plans);
  lines.push(`Clip plans by status: ${JSON.stringify(counts)}`);

  const upcoming = plans
    .filter((plan) => plan.scheduledAt && ["approved", "ready"].includes(plan.status))
    .sort((a, b) => (a.scheduledAt ?? "").localeCompare(b.scheduledAt ?? ""))
    .slice(0, 6);
  if (upcoming.length > 0) {
    lines.push(
      "Scheduled Shorts:\n" +
        upcoming
          .map(
            (plan) =>
              `- "${plan.clip.title}" on ${plan.scheduledAt} (${plan.status}, ${plan.clip.privacy})`,
          )
          .join("\n"),
    );
  }

  const { scheduler } = settings;
  lines.push(
    `Posting rules: hours ${scheduler.postHours.join(", ")} (${scheduler.timezone}), ` +
      `limit ${scheduler.dailyPostLimit}/day, minimum gap ${scheduler.minGapMinutes} min, ` +
      `scheduler ${scheduler.enabled ? "enabled" : "disabled"}.`,
  );

  return lines.join("\n\n").slice(0, 7000);
}

const ANALYST_SYSTEM =
  "You are the analyst of a YouTube channel. Answer questions about the channel, its videos, " +
  "the Shorts pipeline and the publishing schedule using ONLY the data below. If the data is " +
  "sample data, say so. Be concrete: cite video titles and numbers. Keep answers under 200 words " +
  "and use short markdown bullets when listing things. If the data cannot answer the question, " +
  "say what is missing.";

/** One turn of the channel analyst chat. */
export async function analystReply(
  connection: AiConnection,
  context: string,
  history: AiChatMessage[],
  question: string,
): Promise<string> {
  const messages: AiMessage[] = [
    { role: "system", content: `${ANALYST_SYSTEM}\n\nChannel data:\n${context}` },
    ...history.slice(-8).map((message) => ({ role: message.role, content: message.content })),
    { role: "user", content: question },
  ];
  return chatCompletion(connection, messages, { temperature: 0.4, maxTokens: 1200 });
}

/* -------------------------------------------------------------------------- */
/* Idea mixer                                                                 */
/* -------------------------------------------------------------------------- */

export interface IdeaMixProposal {
  title: string;
  rationale: string;
}

/**
 * Mixes one idea with the built-in backlog: the model combines both into
 * concrete, small improvements. Falls back to an empty list when the answer
 * cannot be parsed (the caller then uses the local matcher).
 */
export async function mixIdeaWithAi(
  connection: AiConnection,
  idea: { title: string; notes: string; category: string; impact: string },
  backlog: { title: string; description: string }[],
): Promise<IdeaMixProposal[]> {
  const prompt = [
    "A creator wrote this idea for their YouTube Shorts app. Mix it with the closest suggestions from the backlog (or with your own) and propose concrete improvements.",
    "",
    `Idea: ${idea.title}`,
    `Category: ${idea.category} · Impact: ${idea.impact}`,
    idea.notes.trim() ? `Details: ${idea.notes.trim().slice(0, 1500)}` : "Details: (none)",
    "",
    "Backlog:",
    ...backlog.map((item) => `- ${item.title}: ${item.description}`),
    "",
    'Return JSON only, with this exact shape: {"mixes":[{"title":"…","rationale":"…"}]}',
    "Rules:",
    "- exactly 3 mixes, each one a small, actionable change that combines the idea with a backlog suggestion or adds something new;",
    "- title: at most 80 characters, no numbering;",
    "- rationale: one sentence (at most 200 characters) explaining the benefit;",
    "- same language as the idea.",
  ].join("\n");

  const text = await chatCompletion(
    connection,
    [
      { role: "system", content: SYSTEM },
      { role: "user", content: prompt },
    ],
    { temperature: 0.7, maxTokens: 700 },
  );

  const data = asRecord(extractJson(text));
  const raw = Array.isArray(data.mixes) ? data.mixes : [];
  const mixes: IdeaMixProposal[] = [];
  for (const item of raw) {
    const record = asRecord(item);
    const title = cleanText(record.title, 90);
    if (!title) continue;
    mixes.push({ title, rationale: cleanText(record.rationale, 220) });
  }
  return mixes.slice(0, 3);
}
