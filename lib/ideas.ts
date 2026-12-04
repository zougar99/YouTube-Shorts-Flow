import type { BacklogItem, Idea, IdeaCategory, IdeaImpact, IdeaMix } from "./types";

/**
 * Ideas: the user writes what they want to change or add, and the app mixes
 * each idea with the built-in suggestions (and, when an LLM provider is
 * connected, with fresh suggestions). Pure functions only, so the module can
 * be used from the client and unit-tested.
 */

export const IDEA_CATEGORIES: { id: IdeaCategory; label: string }[] = [
  { id: "content", label: "Content quality" },
  { id: "workflow", label: "Workflow" },
  { id: "analytics", label: "Analytics" },
  { id: "ai", label: "AI" },
  { id: "dev", label: "Developer" },
  { id: "other", label: "Other" },
];

export const IDEA_IMPACTS: { id: IdeaImpact; label: string }[] = [
  { id: "high", label: "High impact" },
  { id: "medium", label: "Medium impact" },
  { id: "low", label: "Low impact" },
];

export const IDEA_STATUSES: { id: Idea["status"]; label: string }[] = [
  { id: "inbox", label: "Inbox" },
  { id: "planned", label: "Planned" },
  { id: "doing", label: "In progress" },
  { id: "done", label: "Done" },
  { id: "dropped", label: "Dropped" },
];

/** Suggestions shipped with the app. They are the starting point of every mix. */
export const BACKLOG: BacklogItem[] = [
  {
    id: "autopilot-calendar",
    title: "Autopilot calendar",
    description:
      "Fill the week automatically: pick the best unused highlights until the daily limit is reached, write the titles with the AI provider and schedule the drafts.",
    category: "workflow",
    effort: "M",
    impact: "high",
    keywords: ["calendar", "schedule", "week", "auto", "automatic", "batch", "plan", "slot"],
  },
  {
    id: "best-time-to-post",
    title: "Best time to post",
    description:
      "Replace fixed posting hours with hours derived from the channel's own analytics (views by hour and day of week), with a manual override.",
    category: "analytics",
    effort: "M",
    impact: "high",
    keywords: ["time", "hour", "post", "publish", "schedule", "analytics", "best", "day"],
  },
  {
    id: "thumbnail-picker",
    title: "Thumbnail and cover picker",
    description:
      "Scrub the rendered clip, pick a frame, overlay the title and upload it with thumbnails.set.",
    category: "content",
    effort: "M",
    impact: "medium",
    keywords: ["thumbnail", "cover", "image", "frame", "poster", "title"],
  },
  {
    id: "retention-feedback",
    title: "Retention feedback loop",
    description:
      "Show retention curves and the hook rate of the Shorts published here, and use them to improve highlight detection.",
    category: "analytics",
    effort: "M",
    impact: "high",
    keywords: ["retention", "hook", "curve", "analytics", "stats", "performance", "views"],
  },
  {
    id: "shorts-leaderboard",
    title: "Shorts leaderboard",
    description:
      "Rank the Shorts published from the app by views per day, hook rate and retention, to see what works and repeat it.",
    category: "analytics",
    effort: "S",
    impact: "medium",
    keywords: ["leaderboard", "rank", "top", "best", "stats", "views", "compare", "performance"],
  },
  {
    id: "caption-styles",
    title: "Caption styles",
    description:
      "Presets for the word-level captions (font, colours, position, words per line) saved in the settings.",
    category: "content",
    effort: "S",
    impact: "medium",
    shipped: true,
    keywords: ["caption", "subtitle", "font", "color", "colour", "style", "word", "text"],
  },
  {
    id: "transcript-aware-ai",
    title: "Transcript-aware AI",
    description:
      "Send the real transcript of the selected segment to the LLM instead of only the title and description.",
    category: "ai",
    effort: "M",
    impact: "high",
    keywords: ["transcript", "ai", "llm", "title", "description", "context", "prompt"],
  },
  {
    id: "hook-generator",
    title: "Hook generator",
    description:
      "Generate five opening lines for a clip from its transcript and test them as the burned-in caption.",
    category: "ai",
    effort: "S",
    impact: "medium",
    keywords: ["hook", "intro", "opening", "caption", "title", "ai", "first"],
  },
  {
    id: "comment-mining",
    title: "Comment mining",
    description:
      "Summarize the top comments of your videos with the LLM to find the questions and moments that deserve a Short.",
    category: "ai",
    effort: "M",
    impact: "medium",
    keywords: ["comment", "audience", "question", "topic", "idea", "ai", "summary"],
  },
  {
    id: "dynamic-zooms",
    title: "Dynamic zooms and speed ramps",
    description:
      "Punch-in zooms on sentence boundaries and slight speed changes to keep retention.",
    category: "content",
    effort: "M",
    impact: "medium",
    keywords: ["zoom", "speed", "ramp", "effect", "edit", "retention", "punch"],
  },
  {
    id: "music-bed",
    title: "Music bed and sound design",
    description: "Add a royalty-free music track under the clip, with ducking.",
    category: "content",
    effort: "M",
    impact: "medium",
    keywords: ["music", "sound", "audio", "track", "bed", "volume"],
  },
  {
    id: "multi-language",
    title: "Multi-language dubbing",
    description: "Voice-over or subtitles in other languages for the same clip.",
    category: "content",
    effort: "L",
    impact: "medium",
    keywords: ["language", "translate", "dub", "arabic", "french", "darija", "subtitle", "voice"],
  },
  {
    id: "multi-platform",
    title: "Multi-platform publishing",
    description:
      "Publish the same clip to TikTok, Instagram Reels and Facebook Reels with per-platform titles.",
    category: "workflow",
    effort: "L",
    impact: "high",
    keywords: ["tiktok", "instagram", "reels", "facebook", "platform", "cross", "publish"],
  },
  {
    id: "team-review",
    title: "Team review",
    description: "Roles (editor / reviewer), comments on a clip and shareable review links.",
    category: "workflow",
    effort: "L",
    impact: "medium",
    keywords: ["team", "review", "role", "comment", "share", "link", "approve", "user"],
  },
  {
    id: "mcp-write-tools",
    title: "MCP write tools",
    description:
      "Let a coding agent create draft plans or change the schedule through MCP, behind an explicit opt-in.",
    category: "dev",
    effort: "M",
    impact: "medium",
    keywords: ["mcp", "agent", "claude", "codex", "opencode", "tool", "write", "api"],
  },
  {
    id: "notifications",
    title: "Notifications",
    description: "Telegram, Discord or e-mail when a Short is published or fails.",
    category: "workflow",
    effort: "S",
    impact: "medium",
    keywords: ["notification", "telegram", "discord", "email", "alert", "message", "fail"],
  },
  {
    id: "sheets-sync",
    title: "Sheets and Notion sync",
    description: "Export the calendar and analytics to Google Sheets; import an ideas list.",
    category: "workflow",
    effort: "M",
    impact: "medium",
    keywords: ["sheets", "google", "notion", "export", "import", "sync", "spreadsheet", "idea"],
  },
  {
    id: "webhooks",
    title: "Webhooks and automation",
    description: "Trigger plan creation from n8n, Zapier or Make through the existing JSON API.",
    category: "dev",
    effort: "S",
    impact: "medium",
    keywords: ["webhook", "n8n", "zapier", "make", "automation", "api", "trigger", "integrate"],
  },
  {
    id: "mobile-pwa",
    title: "Mobile app (PWA)",
    description: "Installable app to approve and publish from a phone.",
    category: "workflow",
    effort: "M",
    impact: "medium",
    shipped: true,
    keywords: ["mobile", "phone", "pwa", "app", "install", "android", "ios"],
  },
  {
    id: "docker",
    title: "Docker image",
    description: "One command to run everything, with FFmpeg and yt-dlp included.",
    category: "dev",
    effort: "M",
    impact: "medium",
    keywords: ["docker", "container", "deploy", "install", "server", "host", "self-host"],
  },
  {
    id: "backup-restore",
    title: "Backup and restore",
    description: "Export and import .data (plans and settings); optional sync of clips to object storage.",
    category: "dev",
    effort: "M",
    impact: "medium",
    shipped: true,
    keywords: ["backup", "restore", "export", "import", "data", "storage", "save"],
  },
  {
    id: "retry-backoff",
    title: "Retry with backoff",
    description: "Retry transient upload failures and alert when the scheduler has not ticked for a while.",
    category: "dev",
    effort: "S",
    impact: "medium",
    keywords: ["retry", "error", "fail", "upload", "backoff", "scheduler", "alert"],
  },
  {
    id: "duplicate-guard",
    title: "Duplicate guard",
    description: "Warn when a planned clip overlaps a segment that was already published.",
    category: "workflow",
    effort: "S",
    impact: "medium",
    shipped: true,
    keywords: ["duplicate", "overlap", "same", "already", "warn", "clip", "repeat"],
  },
  {
    id: "content-id",
    title: "Content ID pre-check",
    description: "Flag music-heavy segments before publishing.",
    category: "content",
    effort: "M",
    impact: "medium",
    keywords: ["copyright", "music", "content id", "claim", "strike", "check"],
  },
  {
    id: "localization",
    title: "Interface in French and Arabic",
    description: "French, Arabic (right to left) and English interface.",
    category: "workflow",
    effort: "M",
    impact: "medium",
    keywords: ["language", "french", "arabic", "darija", "translate", "ui", "interface", "rtl"],
  },
  {
    id: "ab-titles",
    title: "A/B titles",
    description:
      "Change the title of a published Short after a few hours and keep the variant with better velocity.",
    category: "analytics",
    effort: "M",
    impact: "medium",
    keywords: ["a/b", "test", "title", "variant", "experiment", "velocity", "change"],
  },
  {
    id: "smart-crop",
    title: "Smart vertical crop",
    description:
      "Keep the speaker in frame when a 16:9 video becomes 9:16: follow the face with a light detector instead of a fixed center crop.",
    category: "content",
    effort: "L",
    impact: "high",
    keywords: ["crop", "vertical", "face", "speaker", "framing", "portrait", "9:16", "track"],
  },
  {
    id: "local-transcription",
    title: "Local speech-to-text",
    description:
      "Transcribe the source with a local Whisper model when the video has no caption track, so word-level captions and the AI always have words to work with.",
    category: "ai",
    effort: "L",
    impact: "high",
    keywords: ["whisper", "transcribe", "transcription", "speech", "stt", "audio", "words"],
  },
  {
    id: "most-replayed",
    title: "Most-replayed highlights",
    description:
      "Use the “most replayed” heatmap of the long video, not only its average curve, to propose the moments viewers watch again.",
    category: "analytics",
    effort: "M",
    impact: "high",
    keywords: ["replayed", "heatmap", "moment", "highlight", "audience", "rewatch", "segment"],
  },
  {
    id: "source-watcher",
    title: "Watch for new uploads",
    description:
      "Poll the channel (or a folder on disk) and create draft plans for every new long video, with the best moments already suggested.",
    category: "workflow",
    effort: "M",
    impact: "high",
    keywords: ["watch", "upload", "poll", "folder", "automatic", "draft", "rss", "detect"],
  },
  {
    id: "hook-score",
    title: "Hook score",
    description:
      "Rate the first three seconds of a clip (speech density, a question or a number, a clean cut) and warn before rendering when the opening is weak.",
    category: "content",
    effort: "S",
    impact: "high",
    keywords: ["hook", "score", "first", "seconds", "opening", "rate", "weak"],
  },
  {
    id: "clip-preview",
    title: "Clip preview player",
    description:
      "Scrub the selected range with a mini player in the Studio, with the 9:16 framing and the caption style applied, before spending time on a render.",
    category: "content",
    effort: "M",
    impact: "medium",
    keywords: ["preview", "player", "scrub", "studio", "before", "range", "frame"],
  },
  {
    id: "safe-zone",
    title: "Safe-zone check",
    description:
      "Warn when captions or key content fall under the Shorts interface (bottom fifth, buttons on the right) and suggest a safer caption position.",
    category: "content",
    effort: "S",
    impact: "medium",
    keywords: ["safe", "zone", "overlay", "interface", "buttons", "position", "hidden"],
  },
  {
    id: "dead-air",
    title: "Dead-air trimming",
    description:
      "Remove pauses and filler words inside the selected range so the Short keeps moving, with a preview of the tightened cut.",
    category: "content",
    effort: "M",
    impact: "medium",
    keywords: ["silence", "pause", "filler", "trim", "dead", "air", "tight", "uhm"],
  },
  {
    id: "seamless-loop",
    title: "Seamless loop ending",
    description:
      "End the clip on a pause and fade the last frames into the first ones, so the Short loops without a visible restart.",
    category: "content",
    effort: "M",
    impact: "medium",
    keywords: ["loop", "ending", "end", "fade", "restart", "seamless", "transition"],
  },
  {
    id: "series",
    title: "Series and playlists",
    description:
      "Group Shorts into a series with a shared title prefix, a YouTube playlist and an ordered publishing plan.",
    category: "workflow",
    effort: "M",
    impact: "medium",
    keywords: ["series", "playlist", "group", "episode", "prefix", "order", "collection"],
  },
  {
    id: "description-templates",
    title: "Description and hashtag templates",
    description:
      "Reusable templates with variables ({title}, {video_url}, {hashtags}) for descriptions and tags, per series or for the whole channel.",
    category: "content",
    effort: "S",
    impact: "medium",
    keywords: ["description", "hashtag", "template", "tags", "variable", "reuse"],
  },
  {
    id: "bulk-actions",
    title: "Bulk queue actions",
    description: "Select several plans to approve, reschedule, retry or delete at once.",
    category: "workflow",
    effort: "S",
    impact: "medium",
    keywords: ["bulk", "select", "multiple", "batch", "approve", "reschedule", "many"],
  },
  {
    id: "csv-import",
    title: "Bulk plan import (CSV)",
    description:
      "Create draft plans from a spreadsheet: one row per clip with the video, start, end, title and date.",
    category: "workflow",
    effort: "S",
    impact: "medium",
    keywords: ["csv", "spreadsheet", "import", "rows", "excel", "table"],
  },
  {
    id: "calendar-drag",
    title: "Drag and drop calendar",
    description:
      "Move a Short to another day or slot by dragging it, with the daily limit and the posting hours respected.",
    category: "workflow",
    effort: "M",
    impact: "medium",
    keywords: ["drag", "drop", "calendar", "move", "reschedule", "slot"],
  },
  {
    id: "drive-import",
    title: "Import from Google Drive",
    description:
      "Pick a source video from Google Drive instead of a local path or a YouTube link.",
    category: "workflow",
    effort: "M",
    impact: "medium",
    keywords: ["drive", "google", "import", "source", "cloud", "file"],
  },
  {
    id: "multi-channel",
    title: "Multiple channels",
    description:
      "Connect several YouTube channels, each with its own queue, schedule and defaults.",
    category: "workflow",
    effort: "L",
    impact: "medium",
    keywords: ["multiple", "second", "workspace", "switch", "accounts", "several", "brand"],
  },
  {
    id: "ai-budget",
    title: "AI usage budget",
    description:
      "A daily cap on requests or tokens per provider, with a small usage log, so a busy week cannot run up a surprise bill.",
    category: "ai",
    effort: "S",
    impact: "medium",
    keywords: ["budget", "cost", "tokens", "usage", "limit", "quota", "bill", "spend"],
  },
  {
    id: "prompt-library",
    title: "Prompt library",
    description:
      "Save your own prompts for titles, hooks and clip ideas, and reuse them in the AI Studio.",
    category: "ai",
    effort: "S",
    impact: "medium",
    keywords: ["prompt", "library", "custom", "save", "reuse", "preset", "instructions"],
  },
  {
    id: "scoped-tokens",
    title: "Scoped API tokens",
    description:
      "Create and revoke tokens for scripts and MCP clients, with read-only or read-write scopes, instead of one shared secret.",
    category: "dev",
    effort: "M",
    impact: "medium",
    keywords: ["token", "api key", "scope", "revoke", "script", "security", "access"],
  },
  {
    id: "undo-trash",
    title: "Undo and trash",
    description:
      "Deleting a plan or an idea moves it to a trash for a while, with a one-click restore.",
    category: "workflow",
    effort: "S",
    impact: "medium",
    keywords: ["undo", "trash", "restore", "delete", "recover", "accident", "mistake"],
  },
  {
    id: "watermark",
    title: "Watermark and end card",
    description:
      "Overlay the channel logo in a corner and a short “watch the full video” end card on the last two seconds.",
    category: "content",
    effort: "S",
    impact: "low",
    keywords: ["watermark", "logo", "branding", "end card", "overlay", "subscribe", "corner"],
  },
  {
    id: "health-check",
    title: "Health check endpoint",
    description:
      "GET /api/health for uptime monitors and container health checks: the app answers with its version and its mode, without any secret.",
    category: "dev",
    effort: "S",
    impact: "low",
    keywords: ["health", "uptime", "monitor", "status", "ping", "container"],
    shipped: true,
  },
];

const STOPWORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "have", "has", "are", "was", "were",
  "into", "your", "you", "our", "can", "want", "need", "add", "new", "more", "use", "using",
  "make", "get", "all", "any", "when", "how", "what", "why", "who", "its", "it's", "also",
  "dans", "pour", "avec", "les", "des", "une", "que", "qui", "sur", "plus", "moi", "je",
  "bghit", "kayn", "wla", "ou", "had", "chi", "3la", "dyal", "li", "f", "b",
]);

/** Words that are in every idea and every suggestion: they say nothing. */
const GENERIC = new Set([
  "short", "shorts", "video", "videos", "clip", "clips", "youtube", "channel", "content", "app",
]);

/** Lower-case words of at least 3 characters, without stop words. */
export function tokenize(text: string): string[] {
  return (text ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 3 && !STOPWORDS.has(word));
}

export interface BacklogMatch {
  item: BacklogItem;
  score: number;
}

/**
 * A keyword matches a word when they are equal, or when one is the beginning
 * of the other (publish / published, short / shorts). Both must be long
 * enough, so "ai" does not match "fails".
 */
function keywordHit(keyword: string, words: Set<string>): boolean {
  if (words.has(keyword)) return true;
  if (keyword.length < 4) return false;
  for (const word of words) {
    if (word.length >= 4 && (word.startsWith(keyword) || keyword.startsWith(word))) return true;
  }
  return false;
}

/**
 * Below this score a suggestion is too loosely related to be shown: one
 * generic keyword hit alone (2 points) is not enough.
 */
const MIN_SCORE = 3;

const IMPACT_RANK: Record<IdeaImpact, number> = { high: 3, medium: 2, low: 1 };
const EFFORT_RANK: Record<BacklogItem["effort"], number> = { S: 1, M: 2, L: 3 };

/**
 * Backlog items related to an idea: keyword hits count double, shared words
 * once, and the category adds a small bonus. When fewer than `limit` items are
 * related enough, the list is completed with the best items of the same
 * category (score 0). Suggestions that are already in the app are never
 * offered.
 */
export function matchBacklog(
  idea: { title: string; notes?: string; category?: IdeaCategory },
  limit = 3,
  backlog: BacklogItem[] = BACKLOG,
): BacklogMatch[] {
  const wanted = Math.max(1, limit);
  const words = new Set(tokenize(`${idea.title} ${idea.notes ?? ""}`));
  const open = backlog.filter((item) => !item.shipped);
  const result = open
    .map((item) => {
      const keywordHits = item.keywords.filter((keyword) => keywordHit(keyword.toLowerCase(), words))
        .length;
      const itemWords = new Set(tokenize(`${item.title} ${item.description}`));
      const shared = [...words].filter((word) => itemWords.has(word) && !GENERIC.has(word)).length;
      const categoryBonus = idea.category && idea.category === item.category ? 1 : 0;
      const score = keywordHits * 2 + shared + categoryBonus;
      return { item, score };
    })
    .filter((match) => match.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title))
    .slice(0, wanted);

  if (result.length < wanted && idea.category && idea.category !== "other") {
    const used = new Set(result.map((match) => match.item.id));
    const filler = open
      .filter((item) => item.category === idea.category && !used.has(item.id))
      .sort(
        (a, b) =>
          IMPACT_RANK[b.impact] - IMPACT_RANK[a.impact] ||
          EFFORT_RANK[a.effort] - EFFORT_RANK[b.effort] ||
          a.title.localeCompare(b.title),
      );
    for (const item of filler) {
      if (result.length >= wanted) break;
      result.push({ item, score: 0 });
    }
  }
  return result;
}

function mixId(backlogId: string): string {
  return `backlog:${backlogId}`;
}

/** Local mixer (no AI): attaches the closest backlog suggestions to an idea. */
export function mixIdeaLocally(
  idea: { title: string; notes?: string; category?: IdeaCategory },
  limit = 3,
  backlog: BacklogItem[] = BACKLOG,
): IdeaMix[] {
  return matchBacklog(idea, limit, backlog).map(({ item }) => ({
    id: mixId(item.id),
    title: item.title,
    rationale: item.description,
    source: "backlog" as const,
  }));
}

/** Backlog item with the given id. */
export function backlogItem(id: string): BacklogItem | undefined {
  return BACKLOG.find((item) => item.id === id);
}

/** All the ideas as a Markdown document, grouped by status. */
export function ideasToMarkdown(ideas: Idea[], exportedAt: string): string {
  const lines = ["# Maqass ideas", "", `_Exported ${exportedAt.slice(0, 10)}_`, ""];
  for (const status of IDEA_STATUSES) {
    const group = ideas.filter((idea) => idea.status === status.id);
    if (group.length === 0) continue;
    lines.push(`## ${status.label} (${group.length})`, "");
    for (const idea of group) {
      const category = IDEA_CATEGORIES.find((item) => item.id === idea.category)?.label ?? idea.category;
      lines.push(`### ${idea.title}`, "", `- Category: ${category}`, `- Impact: ${idea.impact}`, "");
      if (idea.notes.trim()) lines.push(idea.notes.trim(), "");
      if (idea.mixes.length > 0) {
        lines.push("Mixed with:", "");
        for (const mix of idea.mixes) {
          lines.push(`- ${mix.title}${mix.rationale ? `: ${mix.rationale}` : ""} (${mix.source === "ai" ? "AI" : "suggestion"})`);
        }
        lines.push("");
      }
    }
  }
  return lines.join("\n").trimEnd() + "\n";
}

/** Prompt that turns an idea into a task for the Dev Agent. */
export function ideaPrompt(idea: Pick<Idea, "title" | "notes" | "category" | "impact" | "mixes">): string {
  const lines = [
    "Implement this idea in the Maqass repository (Next.js 16 App Router, TypeScript, Tailwind CSS, file-based store in .data).",
    "",
    `Idea: ${idea.title}`,
    `Category: ${idea.category} · Impact: ${idea.impact}`,
  ];
  if (idea.notes.trim()) lines.push("", "Details:", idea.notes.trim());
  if (idea.mixes.length > 0) {
    lines.push("", "Suggestions to mix in (use the ones that fit):");
    for (const mix of idea.mixes) lines.push(`- ${mix.title}: ${mix.rationale}`);
  }
  lines.push(
    "",
    "Start by listing the files to change and the risks, then implement the smallest useful version.",
    "Keep the existing conventions, run `npm run lint`, `npm run typecheck` and `npm test`, and finish with a short summary of what changed.",
  );
  return lines.join("\n");
}
