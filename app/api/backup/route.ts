import { NextResponse, type NextRequest } from "next/server";
import { settingsPatch } from "@/lib/settings";
import { APP_NAME } from "@/lib/version";
import {
  getSettings,
  importIdeas,
  importPlans,
  listIdeas,
  listPlans,
  updateSettings,
} from "@/lib/store";
import {
  ACTIVE_STATUSES,
  type ClipPlan,
  type FitMode,
  type Idea,
  type IdeaCategory,
  type IdeaImpact,
  type IdeaStatus,
  type PlanLog,
  type PlanStatus,
  type Privacy,
} from "@/lib/types";

export const dynamic = "force-dynamic";

const BACKUP_VERSION = 1;
/** Identifier written in every backup file (was "shorts-flow" before the rename). */
const BACKUP_APP = APP_NAME;
const STATUSES: PlanStatus[] = [
  "draft",
  "approved",
  "downloading",
  "cutting",
  "ready",
  "publishing",
  "published",
  "failed",
];
const PRIVACIES: Privacy[] = ["private", "unlisted", "public"];
const FITS: FitMode[] = ["crop", "blur"];
const IDEA_STATUSES: IdeaStatus[] = ["inbox", "planned", "doing", "done", "dropped"];
const IDEA_CATEGORIES: IdeaCategory[] = ["content", "workflow", "analytics", "ai", "dev", "other"];
const IDEA_IMPACTS: IdeaImpact[] = ["low", "medium", "high"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

/** A plan from a backup file, or null when it is not usable. */
function cleanPlan(raw: unknown): ClipPlan | null {
  if (!isRecord(raw)) return null;
  const id = text(raw.id, 80);
  const source = isRecord(raw.source) ? raw.source : null;
  const clip = isRecord(raw.clip) ? raw.clip : null;
  if (!id || !source || !clip) return null;
  if (source.type !== "youtube" && source.type !== "local") return null;
  const startSec = Number(clip.startSec);
  const endSec = Number(clip.endSec);
  const title = text(clip.title, 100);
  if (!title || !Number.isFinite(startSec) || !Number.isFinite(endSec) || endSec <= startSec) {
    return null;
  }
  if (raw.rightsConfirmed !== true) return null;
  const status = STATUSES.includes(raw.status as PlanStatus) ? (raw.status as PlanStatus) : "draft";
  const now = new Date().toISOString();
  const plan: ClipPlan = {
    id,
    createdAt: text(raw.createdAt, 40) || now,
    updatedAt: now,
    source: {
      type: source.type,
      title: text(source.title, 300) || "Video",
      ...(typeof source.videoId === "string" ? { videoId: source.videoId.slice(0, 20) } : {}),
      ...(typeof source.url === "string" ? { url: source.url.slice(0, 500) } : {}),
      ...(typeof source.path === "string" ? { path: source.path.slice(0, 1000) } : {}),
      ...(typeof source.thumbnail === "string" ? { thumbnail: source.thumbnail.slice(0, 1000) } : {}),
      ...(Number.isFinite(Number(source.durationSec)) ? { durationSec: Number(source.durationSec) } : {}),
    },
    clip: {
      startSec,
      endSec,
      fit: FITS.includes(clip.fit as FitMode) ? (clip.fit as FitMode) : "crop",
      title,
      description: text(clip.description, 5000),
      tags: Array.isArray(clip.tags) ? clip.tags.map((tag) => text(tag, 60)).filter(Boolean) : [],
      privacy: PRIVACIES.includes(clip.privacy as Privacy) ? (clip.privacy as Privacy) : "private",
      caption: text(clip.caption, 120),
      ...(clip.subtitles === true ? { subtitles: true } : {}),
      ...(typeof clip.script === "string" ? { script: clip.script.slice(0, 20000) } : {}),
    },
    rightsConfirmed: true,
    // A restored plan is never left "running": it goes back to the queue.
    status: ACTIVE_STATUSES.includes(status) ? "approved" : status,
    scheduledAt: typeof raw.scheduledAt === "string" ? raw.scheduledAt : null,
    logs: Array.isArray(raw.logs)
      ? raw.logs
          .filter(isRecord)
          .map((entry): PlanLog => ({
            at: text(entry.at, 40) || now,
            level:
              entry.level === "warn" || entry.level === "error"
                ? entry.level
                : ("info" as const),
            message: text(entry.message, 500),
          }))
          .slice(-80)
      : [],
    ...(raw.demo === true ? { demo: true } : {}),
  };
  if (isRecord(raw.output)) {
    const sizeBytes = Number(raw.output.sizeBytes);
    plan.output = {
      file: text(raw.output.file, 1000),
      ...(typeof raw.output.poster === "string" ? { poster: raw.output.poster.slice(0, 1000) } : {}),
      sizeBytes: Number.isFinite(sizeBytes) ? sizeBytes : 0,
      durationSec: Number(raw.output.durationSec) || 0,
    };
  }
  if (isRecord(raw.published) && typeof raw.published.videoId === "string") {
    plan.published = {
      videoId: raw.published.videoId.slice(0, 20),
      url: text(raw.published.url, 500),
      publishedAt: text(raw.published.publishedAt, 40) || now,
    };
  }
  if (typeof raw.error === "string") plan.error = raw.error.slice(0, 500);
  return plan;
}

/** An idea from a backup file, or null when it is not usable. */
function cleanIdea(raw: unknown): Idea | null {
  if (!isRecord(raw)) return null;
  const id = text(raw.id, 80);
  const title = text(raw.title, 140).trim();
  if (!id || !title) return null;
  const now = new Date().toISOString();
  const mixes = Array.isArray(raw.mixes)
    ? raw.mixes
        .filter(isRecord)
        .map((mix) => ({
          id: text(mix.id, 80) || now,
          title: text(mix.title, 140),
          rationale: text(mix.rationale, 400),
          source: mix.source === "ai" ? ("ai" as const) : ("backlog" as const),
        }))
        .filter((mix) => mix.title.length > 0)
        .slice(0, 12)
    : [];
  return {
    id,
    createdAt: text(raw.createdAt, 40) || now,
    updatedAt: now,
    title,
    notes: text(raw.notes, 3000),
    category: IDEA_CATEGORIES.includes(raw.category as IdeaCategory)
      ? (raw.category as IdeaCategory)
      : "other",
    impact: IDEA_IMPACTS.includes(raw.impact as IdeaImpact) ? (raw.impact as IdeaImpact) : "medium",
    status: IDEA_STATUSES.includes(raw.status as IdeaStatus) ? (raw.status as IdeaStatus) : "inbox",
    source: raw.source === "backlog" ? "backlog" : "user",
    ...(typeof raw.backlogId === "string" ? { backlogId: raw.backlogId.slice(0, 80) } : {}),
    mixes,
  };
}

/** GET: plans, ideas and settings as a downloadable JSON file (no secrets). */
export async function GET() {
  const [settings, plans, ideas] = await Promise.all([getSettings(), listPlans(), listIdeas()]);
  const exportedAt = new Date().toISOString();
  const bundle = { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt, settings, plans, ideas };
  return new NextResponse(JSON.stringify(bundle, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="maqass-backup-${exportedAt.slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}

/** POST: restores a backup. Items are merged by id; invalid ones are skipped. */
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  // Backups made before the app was renamed carry the old id.
  if (!isRecord(body) || (body.app !== BACKUP_APP && body.app !== "shorts-flow")) {
    return NextResponse.json({ error: "This is not a Maqass backup file" }, { status: 400 });
  }
  if (Number(body.version) > BACKUP_VERSION) {
    return NextResponse.json(
      { error: "This backup was made by a newer version of the app" },
      { status: 400 },
    );
  }

  let settingsImported = false;
  if (isRecord(body.settings)) {
    const current = await getSettings();
    const { patch, errors } = settingsPatch(current, body.settings as never);
    if (errors.length > 0) {
      return NextResponse.json({ error: errors.join(" "), errors }, { status: 400 });
    }
    if (Object.keys(patch).length > 0) {
      await updateSettings(patch);
      settingsImported = true;
    }
  }

  const plans = (Array.isArray(body.plans) ? body.plans : [])
    .map(cleanPlan)
    .filter((plan): plan is ClipPlan => plan !== null);
  const ideas = (Array.isArray(body.ideas) ? body.ideas : [])
    .map(cleanIdea)
    .filter((idea): idea is Idea => idea !== null);

  if (plans.length > 0) await importPlans(plans);
  if (ideas.length > 0) await importIdeas(ideas);

  return NextResponse.json({
    ok: true,
    imported: { plans: plans.length, ideas: ideas.length },
    settings: settingsImported,
  });
}
