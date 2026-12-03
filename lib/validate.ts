import { parseTags } from "./format";
import type { FitMode, PlanClip, PlanSource, Privacy, SourceType } from "./types";

/** YouTube Shorts can be up to 3 minutes long. */
export const MAX_SHORT_SECONDS = 180;
export const MIN_CLIP_SECONDS = 1;

export interface PlanInput {
  source: PlanSource;
  clip: PlanClip;
  rightsConfirmed: boolean;
  scheduledAt: string | null;
}

export type ValidationResult =
  | { ok: true; value: PlanInput }
  | { ok: false; errors: string[] };

const PRIVACIES: Privacy[] = ["private", "unlisted", "public"];
const FITS: FitMode[] = ["crop", "blur"];
const SOURCE_TYPES: SourceType[] = ["youtube", "local"];

/** Accepts a raw video id or any common YouTube URL; returns the 11-char id. */
export function extractVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) return trimmed;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  let candidate: string | null = null;
  if (host === "youtu.be") {
    candidate = url.pathname.split("/").filter(Boolean)[0] ?? null;
  } else if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com") {
    candidate = url.searchParams.get("v");
    if (!candidate) {
      const [first, second] = url.pathname.split("/").filter(Boolean);
      if (first && ["shorts", "live", "embed", "v"].includes(first)) candidate = second ?? null;
    }
  }
  return candidate && /^[A-Za-z0-9_-]{11}$/.test(candidate) ? candidate : null;
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asNumber(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));
  return Number.isFinite(parsed) ? parsed : null;
}

export function validatePlanInput(raw: unknown): ValidationResult {
  const errors: string[] = [];
  const body = asRecord(raw);
  const rawSource = asRecord(body.source);
  const rawClip = asRecord(body.clip);

  /* ----- source ----- */
  const type = asString(rawSource.type, "youtube") as SourceType;
  if (!SOURCE_TYPES.includes(type)) errors.push("source.type must be 'youtube' or 'local'");

  const source: PlanSource = {
    type,
    title: asString(rawSource.title).trim() || "Untitled source",
  };

  if (type === "youtube") {
    const videoId = extractVideoId(asString(rawSource.videoId) || asString(rawSource.url));
    if (!videoId) {
      errors.push("source.videoId (or source.url) must be a valid YouTube video id or URL");
    } else {
      source.videoId = videoId;
      source.url = `https://www.youtube.com/watch?v=${videoId}`;
    }
    const duration = asNumber(rawSource.durationSec);
    if (duration !== null && duration > 0) source.durationSec = duration;
    const thumbnail = asString(rawSource.thumbnail).trim();
    if (thumbnail) source.thumbnail = thumbnail;
  } else {
    const localPath = asString(rawSource.path).trim();
    if (!localPath) {
      errors.push("source.path is required for a local file");
    } else if (!/^([A-Za-z]:[\\/]|\/|\\\\)/.test(localPath)) {
      errors.push("source.path must be an absolute path");
    } else {
      source.path = localPath;
      if (!rawSource.title) {
        source.title = localPath.split(/[\\/]/).pop() || "Local file";
      }
    }
  }

  /* ----- clip ----- */
  const startSec = asNumber(rawClip.startSec);
  const endSec = asNumber(rawClip.endSec);
  if (startSec === null || startSec < 0) errors.push("clip.startSec must be a number >= 0");
  if (endSec === null || endSec <= 0) errors.push("clip.endSec must be a number > 0");
  if (startSec !== null && endSec !== null) {
    const length = endSec - startSec;
    if (length <= 0) {
      errors.push("clip.endSec must be greater than clip.startSec");
    } else {
      if (length < MIN_CLIP_SECONDS) {
        errors.push(`A clip must be at least ${MIN_CLIP_SECONDS} second long`);
      }
      if (length > MAX_SHORT_SECONDS) {
        errors.push(`A Short cannot be longer than ${MAX_SHORT_SECONDS} seconds (3 minutes)`);
      }
      if (source.durationSec && endSec > source.durationSec + 0.5) {
        errors.push(`clip.endSec is past the end of the source video (${source.durationSec}s)`);
      }
    }
  }

  const title = asString(rawClip.title).trim();
  if (!title) errors.push("clip.title is required");
  if (title.length > 100) errors.push("clip.title must be 100 characters or fewer");

  const description = asString(rawClip.description);
  if (description.length > 5000) errors.push("clip.description must be 5000 characters or fewer");

  const privacy = asString(rawClip.privacy, "private") as Privacy;
  if (!PRIVACIES.includes(privacy)) errors.push("clip.privacy must be private, unlisted or public");

  const fit = asString(rawClip.fit, "crop") as FitMode;
  if (!FITS.includes(fit)) errors.push("clip.fit must be crop or blur");

  const caption = asString(rawClip.caption).trim();
  if (caption.length > 120) errors.push("clip.caption must be 120 characters or fewer");

  const script = asString(rawClip.script).trim();
  if (script.length > 3000) errors.push("clip.script must be 3000 characters or fewer");

  const tags = Array.isArray(rawClip.tags)
    ? rawClip.tags.map((tag) => String(tag))
    : parseTags(asString(rawClip.tags));

  const clip: PlanClip = {
    startSec: startSec ?? 0,
    endSec: endSec ?? 0,
    fit,
    title,
    description,
    tags: tags
      .map((tag) => tag.replace(/^#+/, "").trim())
      .filter(Boolean)
      .slice(0, 15),
    privacy,
    caption,
    subtitles: rawClip.subtitles === true,
    script,
  };

  /* ----- rights + schedule ----- */
  if (body.rightsConfirmed !== true) {
    errors.push("You must confirm that you own (or are licensed to use) the source content");
  }

  let scheduledAt: string | null = null;
  const rawSchedule = body.scheduledAt;
  if (rawSchedule !== null && rawSchedule !== undefined && rawSchedule !== "") {
    const date = new Date(String(rawSchedule));
    if (Number.isNaN(date.getTime())) {
      errors.push("scheduledAt must be a valid date");
    } else {
      scheduledAt = date.toISOString();
    }
  }

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: { source, clip, rightsConfirmed: true, scheduledAt },
  };
}
