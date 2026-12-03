import { randomUUID } from "node:crypto";
import type {
  ActivityEntry,
  AnalyticsPoint,
  ChannelSummary,
  ClipPlan,
  VideoStats,
  VideoSummary,
} from "./types";

/**
 * Built-in demo data. It is shown (clearly labelled) when no YouTube
 * credentials are configured so the UI can be explored without an account.
 */

const DAY_MS = 86_400_000;

function svgDataUri(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const PALETTES: [string, string][] = [
  ["#ef4444", "#7f1d1d"],
  ["#f97316", "#7c2d12"],
  ["#eab308", "#713f12"],
  ["#22c55e", "#14532d"],
  ["#06b6d4", "#164e63"],
  ["#6366f1", "#312e81"],
  ["#ec4899", "#831843"],
];

function thumbnail(index: number, label: string): string {
  const [from, to] = PALETTES[index % PALETTES.length];
  return svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="640" height="360" fill="url(#g)"/><circle cx="320" cy="150" r="54" fill="rgba(0,0,0,.35)"/><path d="M304 122v56l46-28z" fill="#fff"/><text x="36" y="318" font-family="Arial,Helvetica,sans-serif" font-size="96" font-weight="700" fill="rgba(255,255,255,.92)">${label}</text></svg>`,
  );
}

function avatar(): string {
  return svgDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect width="96" height="96" rx="48" fill="#dc2626"/><path d="M38 30v36l30-18z" fill="#fff"/></svg>`,
  );
}

interface DemoSeed {
  title: string;
  durationSec: number;
  views: number;
  likes: number;
  comments: number;
  daysAgo: number;
}

const SEEDS: DemoSeed[] = [
  { title: "How I edit a YouTube video in 30 minutes", durationSec: 872, views: 48_200, likes: 3_100, comments: 214, daysAgo: 40 },
  { title: "5 camera settings every creator should know", durationSec: 550, views: 31_900, likes: 2_400, comments: 168, daysAgo: 25 },
  { title: "My full studio tour 2026", durationSec: 1125, views: 22_400, likes: 1_520, comments: 96, daysAgo: 60 },
  { title: "The truth about YouTube Shorts monetization", durationSec: 665, views: 67_300, likes: 5_200, comments: 487, daysAgo: 12 },
  { title: "Lighting on a budget: 3 setups under $100", durationSec: 468, views: 19_800, likes: 1_310, comments: 74, daysAgo: 90 },
  { title: "Weekly Q&A: editing, gear, sponsors", durationSec: 1330, views: 12_600, likes: 820, comments: 143, daysAgo: 5 },
  { title: "60-second tip: hook your viewer", durationSec: 58, views: 120_400, likes: 9_800, comments: 310, daysAgo: 8 },
  { title: "3 mistakes that kill retention", durationSec: 45, views: 88_100, likes: 7_050, comments: 205, daysAgo: 20 },
  { title: "Best microphone under $50?", durationSec: 52, views: 54_000, likes: 4_120, comments: 151, daysAgo: 33 },
];

export function demoChannel(): ChannelSummary {
  return {
    id: "UC_DEMO_CHANNEL",
    title: "Demo Channel",
    handle: "@demochannel",
    thumbnail: avatar(),
    subscribers: 128_400,
    views: 4_812_300,
    videos: 212,
    uploadsPlaylistId: undefined,
  };
}

export function demoVideos(now = new Date()): VideoSummary[] {
  return SEEDS.map((seed, index) => {
    const publishedAt = new Date(now.getTime() - seed.daysAgo * DAY_MS).toISOString();
    return {
      id: `demo${String(index + 1).padStart(7, "0")}`,
      title: seed.title,
      description: `${seed.title} — demo description.`,
      thumbnail: thumbnail(index, `#${index + 1}`),
      publishedAt,
      durationSec: seed.durationSec,
      views: seed.views,
      likes: seed.likes,
      comments: seed.comments,
      isShort: seed.durationSec <= 180,
      url: "https://www.youtube.com",
      viewsPerDay: Math.round(seed.views / Math.max(1, seed.daysAgo)),
    };
  });
}

export function demoAnalytics(days = 28, now = new Date()): AnalyticsPoint[] {
  const points: AnalyticsPoint[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const date = new Date(now.getTime() - i * DAY_MS);
    const index = days - 1 - i;
    const weekendBoost = date.getUTCDay() === 0 || date.getUTCDay() === 6 ? 900 : 0;
    const views = Math.round(4200 + 700 * Math.sin(index / 2.3) + weekendBoost + index * 45);
    points.push({
      day: date.toISOString().slice(0, 10),
      views,
      watchMinutes: Math.round(views * 2.4),
      subscribers: Math.round(views / 260),
    });
  }
  return points;
}

export function demoStats(): Record<string, VideoStats> {
  return {
    "demo-published-1": { views: 12_300, likes: 1_040, comments: 37 },
  };
}

export function demoPlans(now = new Date()): ClipPlan[] {
  const videos = demoVideos(now);
  const iso = (offsetMs: number) => new Date(now.getTime() + offsetMs).toISOString();
  const pick = (index: number) => {
    const video = videos[index];
    return {
      type: "youtube" as const,
      videoId: video.id,
      url: video.url,
      title: video.title,
      thumbnail: video.thumbnail,
      durationSec: video.durationSec,
    };
  };

  return [
    {
      id: randomUUID(),
      createdAt: iso(-2 * 3600_000),
      updatedAt: iso(-2 * 3600_000),
      source: pick(0),
      clip: {
        startSec: 130,
        endSec: 175,
        fit: "crop",
        title: "The 30-second rule that sped up my edits",
        description: "Cut the dead air first, polish later. #editing #workflow",
        tags: ["editing", "workflow", "productivity"],
        privacy: "private",
        caption: "EDIT FASTER",
      },
      rightsConfirmed: true,
      status: "draft",
      scheduledAt: null,
      logs: [{ at: iso(-2 * 3600_000), level: "info", message: "Plan created (demo)" }],
      demo: true,
    },
    {
      id: randomUUID(),
      createdAt: iso(-9 * 3600_000),
      updatedAt: iso(-8 * 3600_000),
      source: pick(3),
      clip: {
        startSec: 240,
        endSec: 290,
        fit: "blur",
        title: "Why Shorts pay less (and why it still matters)",
        description: "Shorts are a discovery engine, not a revenue engine. #shorts #monetization",
        tags: ["shorts", "monetization", "youtube"],
        privacy: "unlisted",
        caption: "SHORTS ≠ MONEY?",
      },
      rightsConfirmed: true,
      status: "approved",
      scheduledAt: null,
      logs: [
        { at: iso(-9 * 3600_000), level: "info", message: "Plan created (demo)" },
        { at: iso(-8 * 3600_000), level: "info", message: "Approved for processing" },
      ],
      demo: true,
    },
    {
      id: randomUUID(),
      createdAt: iso(-26 * 3600_000),
      updatedAt: iso(-20 * 3600_000),
      source: pick(1),
      clip: {
        startSec: 90,
        endSec: 130,
        fit: "crop",
        title: "The one camera setting to change today",
        description: "Turn off auto white balance. #camera #filmmaking",
        tags: ["camera", "filmmaking"],
        privacy: "public",
        caption: "CHANGE THIS SETTING",
      },
      rightsConfirmed: true,
      status: "ready",
      scheduledAt: iso(26 * 3600_000),
      logs: [
        { at: iso(-26 * 3600_000), level: "info", message: "Plan created (demo)" },
        { at: iso(-25 * 3600_000), level: "info", message: "Approved for processing" },
        { at: iso(-20 * 3600_000), level: "info", message: "Clip rendered (demo — no file)" },
      ],
      demo: true,
    },
    {
      id: randomUUID(),
      createdAt: iso(-4 * DAY_MS),
      updatedAt: iso(-3 * DAY_MS),
      source: pick(5),
      clip: {
        startSec: 600,
        endSec: 655,
        fit: "crop",
        title: "How I pick sponsors (3 rules)",
        description: "Rule 1: only recommend what you already use. #sponsors",
        tags: ["sponsors", "creator"],
        privacy: "public",
        caption: "3 SPONSOR RULES",
      },
      rightsConfirmed: true,
      status: "published",
      scheduledAt: iso(-3 * DAY_MS),
      published: {
        videoId: "demo-published-1",
        url: "https://www.youtube.com",
        publishedAt: iso(-3 * DAY_MS),
      },
      logs: [
        { at: iso(-4 * DAY_MS), level: "info", message: "Plan created (demo)" },
        { at: iso(-3 * DAY_MS), level: "info", message: "Published to YouTube (demo)" },
      ],
      demo: true,
    },
    {
      id: randomUUID(),
      createdAt: iso(-2 * DAY_MS),
      updatedAt: iso(-2 * DAY_MS + 600_000),
      source: pick(4),
      clip: {
        startSec: 300,
        endSec: 340,
        fit: "blur",
        title: "The $30 light that replaced my softbox",
        description: "Budget lighting does not have to look cheap. #lighting",
        tags: ["lighting", "budget"],
        privacy: "private",
        caption: "",
      },
      rightsConfirmed: true,
      status: "failed",
      scheduledAt: null,
      error: "yt-dlp not found. Install it (winget install yt-dlp / pipx install yt-dlp) or set YTDLP_PATH.",
      logs: [
        { at: iso(-2 * DAY_MS), level: "info", message: "Plan created (demo)" },
        { at: iso(-2 * DAY_MS + 600_000), level: "error", message: "Download failed: yt-dlp not found (demo)" },
      ],
      demo: true,
    },
  ];
}

export function demoActivity(now = new Date()): ActivityEntry[] {
  const iso = (offsetMs: number) => new Date(now.getTime() + offsetMs).toISOString();
  return [
    { id: randomUUID(), at: iso(-20 * 3600_000), level: "info", message: "Clip rendered: The one camera setting to change today (demo)" },
    { id: randomUUID(), at: iso(-3 * DAY_MS), level: "info", message: "Published: How I pick sponsors (3 rules) (demo)" },
    { id: randomUUID(), at: iso(-3 * DAY_MS - 60_000), level: "info", message: "Scheduler tick: 1 clip published (demo)" },
  ];
}
