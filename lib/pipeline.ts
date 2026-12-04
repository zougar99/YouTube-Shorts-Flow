import fs from "node:fs/promises";
import path from "node:path";
import {
  alignWords,
  buildAss,
  captionAssOptions,
  clipWords,
  fontFamilyFromPath,
  parseJson3Captions,
  parseSilences,
  resolveCaptionSettings,
  splitWords,
  type SpeechSegment,
  type WordTiming,
} from "./captions";
import { env } from "./env";
import { formatBytes } from "./format";
import {
  appendActivity,
  appendPlanLog,
  getPlan,
  getSettings,
  planWorkDir,
  updatePlan,
} from "./store";
import { findFontFile, getTools, runProcess } from "./tools";
import type { ClipPlan, LogLevel, PlanStatus } from "./types";

export const DEMO_PLAN_ERROR =
  "This is a sample plan. Create a real plan in the Studio to render or publish.";
import { googleErrorMessage, uploadClip } from "./youtube";

/**
 * The clip pipeline:
 *   prepare = download the source (yt-dlp) -> cut a 9:16 clip (ffmpeg) -> poster
 *   publish = upload the rendered clip to YouTube (Data API v3)
 *
 * Jobs run in the background of the Node process; progress is persisted on the
 * plan so the UI can poll it.
 */

type JobKind = "prepare" | "publish" | "auto";

interface Job {
  kind: JobKind;
  promise: Promise<void>;
}

const globalForJobs = globalThis as typeof globalThis & {
  __sfJobs?: Map<string, Job>;
};

const jobs = (globalForJobs.__sfJobs ??= new Map<string, Job>());

export function isRunning(id: string): boolean {
  return jobs.has(id);
}

async function track(id: string, kind: JobKind, run: () => Promise<void>): Promise<void> {
  const existing = jobs.get(id);
  if (existing) return existing.promise;
  const promise = run().catch((error) => {
    console.error(`[pipeline] ${kind} job for plan ${id} crashed:`, error);
  });
  jobs.set(id, { kind, promise });
  try {
    await promise;
  } finally {
    jobs.delete(id);
  }
}

/* -------------------------------------------------------------------------- */
/* Small helpers                                                              */
/* -------------------------------------------------------------------------- */

function tail(text: string, lines = 4, max = 700): string {
  return text.trim().split("\n").slice(-lines).join(" | ").slice(0, max);
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return googleErrorMessage(error);
}

async function log(id: string, level: LogLevel, message: string): Promise<void> {
  await appendPlanLog(id, level, message);
  if (level !== "info") {
    await appendActivity({ level, message, planId: id });
  }
}

async function setStatus(id: string, status: PlanStatus, message?: string): Promise<void> {
  await updatePlan(id, (plan) => {
    plan.status = status;
    plan.progress = 0;
    if (status !== "failed") plan.error = undefined;
  });
  if (message) await appendPlanLog(id, "info", message);
}

const lastProgress = new Map<string, number>();

async function setProgress(id: string, fraction: number): Promise<void> {
  const percent = Math.max(0, Math.min(100, Math.round(fraction * 100)));
  const previous = lastProgress.get(id);
  if (previous !== undefined && Math.abs(percent - previous) < 2 && percent !== 100) return;
  lastProgress.set(id, percent);
  await updatePlan(id, (plan) => {
    plan.progress = percent;
  });
}

async function fail(id: string, error: unknown): Promise<void> {
  const message = errorMessage(error).slice(0, 1000);
  lastProgress.delete(id);
  await updatePlan(id, (plan) => {
    plan.status = "failed";
    plan.error = message;
    plan.progress = undefined;
  });
  await appendPlanLog(id, "error", message);
  await appendActivity({ level: "error", message: `Failed: ${message.slice(0, 240)}`, planId: id });
}

/** Appends " #Shorts" to a title when there is room for it. */
export function withShortsTag(title: string): string {
  const trimmed = title.trim();
  if (/#shorts\b/i.test(trimmed)) return trimmed;
  const suffix = " #Shorts";
  return trimmed.length + suffix.length <= 100 ? `${trimmed}${suffix}` : trimmed;
}

/** ffmpeg filtergraph escaping for a path or arbitrary value. */
export function escapeFilterValue(value: string): string {
  return value
    .replace(/\\/g, "/")
    .replace(/:/g, "\\:")
    .replace(/'/g, "\\'")
    .replace(/,/g, "\\,");
}

/** Wraps a caption into at most 3 short lines (drawtext has no auto-wrap). */
export function wrapCaption(text: string, maxChars = 22, maxLines = 3): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines).join("\n");
}

function cropFilter(overlays: string): string {
  const base =
    "crop=w='min(iw,ih*9/16)':h='min(ih,iw*16/9)'," +
    "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1";
  return overlays ? `${base},${overlays}` : base;
}

function blurFilter(overlays: string): string {
  const overlay = "overlay=(W-w)/2:(H-h)/2,setsar=1";
  const foreground = overlays ? `${overlay},${overlays}` : overlay;
  return (
    "[0:v]split=2[bg][fg];" +
    "[bg]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,gblur=sigma=28,eq=brightness=-0.06[bgb];" +
    "[fg]scale=1080:1920:force_original_aspect_ratio=decrease[fgs];" +
    `[bgb][fgs]${foreground}[v]`
  );
}

async function prepareCaption(
  plan: ClipPlan,
  workDir: string,
  drawtextAvailable: boolean,
): Promise<string | null> {
  const text = plan.clip.caption.trim();
  if (!text) return null;
  if (!drawtextAvailable) {
    await log(plan.id, "warn", "Caption skipped: this ffmpeg build has no drawtext filter");
    return null;
  }
  const font = findFontFile();
  if (!font) {
    await log(plan.id, "warn", "Caption skipped: no TrueType font found (set FONT_PATH)");
    return null;
  }
  await fs.writeFile(path.join(workDir, "caption.txt"), wrapCaption(text), "utf8");
  const fontSize = text.length > 30 ? 54 : 68;
  return (
    `drawtext=fontfile=${escapeFilterValue(font)}:textfile=caption.txt:` +
    `fontcolor=white:fontsize=${fontSize}:borderw=5:bordercolor=black@0.85:` +
    "box=1:boxcolor=black@0.35:boxborderw=20:x=(w-text_w)/2:y=h*0.09"
  );
}

/** Caption file written by yt-dlp next to the source (source.<lang>.json3). */
async function findCaptionFile(workDir: string): Promise<string | null> {
  let files: string[];
  try {
    files = await fs.readdir(workDir);
  } catch {
    return null;
  }
  const tracks = files
    .map((file) => ({ file, lang: /^source\.([^.]+)\.json3$/i.exec(file)?.[1] ?? "" }))
    .filter((track) => track.lang !== "");
  if (tracks.length === 0) return null;
  const preferred = env.subtitleLangs
    .split(",")
    .map((lang) => lang.trim().replace(/\.\*$/, "").toLowerCase())
    .filter(Boolean);
  for (const lang of preferred) {
    const match = tracks.find((track) => track.lang.toLowerCase().startsWith(lang));
    if (match) return match.file;
  }
  return tracks[0].file;
}

/** Speech segments of the clip, from the silences found in its audio. */
async function detectSpeech(
  ffmpegCommand: string,
  sourceFile: string,
  startSec: number,
  duration: number,
): Promise<SpeechSegment[]> {
  try {
    const result = await runProcess(
      ffmpegCommand,
      [
        "-hide_banner",
        "-nostats",
        "-ss",
        String(startSec),
        "-t",
        String(duration),
        "-i",
        sourceFile,
        "-vn",
        "-af",
        "silencedetect=noise=-30dB:d=0.2",
        "-f",
        "null",
        "-",
      ],
      { timeoutMs: 120_000 },
    );
    return parseSilences(result.stderr, duration);
  } catch {
    return [{ start: 0, end: duration }];
  }
}

/**
 * Word-level captions: the captions of the source video when yt-dlp could
 * download them, otherwise the script typed by the user, aligned on the pauses
 * of the audio. Returns the libass filter to append to the video chain.
 */
async function prepareSubtitles(
  plan: ClipPlan,
  sourceFile: string,
  workDir: string,
  ffmpegCommand: string,
  assAvailable: boolean,
): Promise<string | null> {
  if (!plan.clip.subtitles) return null;
  if (!assAvailable) {
    await log(plan.id, "warn", "Word-level captions skipped: this ffmpeg build has no libass");
    return null;
  }
  const font = findFontFile();
  if (!font) {
    await log(plan.id, "warn", "Word-level captions skipped: no TrueType font found (set FONT_PATH)");
    return null;
  }

  const duration = plan.clip.endSec - plan.clip.startSec;
  let words: WordTiming[] = [];
  let origin = "";

  if (plan.source.type === "youtube") {
    const file = await findCaptionFile(workDir);
    if (file) {
      try {
        const json = await fs.readFile(path.join(workDir, file), "utf8");
        words = clipWords(parseJson3Captions(json), plan.clip.startSec, plan.clip.endSec);
        origin = `the captions of the source (${file})`;
      } catch {
        words = [];
      }
    }
  }

  const script = plan.clip.script?.trim() ?? "";
  if (words.length === 0 && script) {
    const segments = await detectSpeech(
      ffmpegCommand,
      sourceFile,
      plan.clip.startSec,
      duration,
    );
    words = alignWords(splitWords(script), segments, duration);
    origin = "the script, aligned on the pauses of the audio";
  }

  if (words.length === 0) {
    await log(
      plan.id,
      "warn",
      "Word-level captions skipped: no captions for this source and no script was provided",
    );
    return null;
  }

  const settings = await getSettings();
  const style = resolveCaptionSettings(settings.captions);
  const ass = buildAss(words, captionAssOptions(style, fontFamilyFromPath(font)));
  await fs.writeFile(path.join(workDir, "captions.ass"), ass, "utf8");
  await log(plan.id, "info", `Word-level captions: ${words.length} words from ${origin}`);
  return (
    `ass=${escapeFilterValue(path.join(workDir, "captions.ass"))}` +
    `:fontsdir=${escapeFilterValue(path.dirname(font))}`
  );
}

async function probeDuration(ffmpegCommand: string, file: string): Promise<number | null> {
  try {
    const result = await runProcess(ffmpegCommand, ["-hide_banner", "-i", file], { timeoutMs: 30_000 });
    const match = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(result.stderr);
    if (!match) return null;
    return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/* Steps                                                                      */
/* -------------------------------------------------------------------------- */

async function downloadSource(plan: ClipPlan, workDir: string): Promise<string> {
  if (plan.source.type === "local") {
    const file = plan.source.path ?? "";
    try {
      await fs.access(file);
    } catch {
      throw new Error(`Local source file not found: ${file}`);
    }
    await log(plan.id, "info", `Using local source: ${file}`);
    return file;
  }

  if (!env.enableClipDownload) {
    throw new Error(
      "Clip download is disabled. Set ENABLE_CLIP_DOWNLOAD=true in .env.local and restart the server.",
    );
  }

  const { ytdlp, ffmpeg } = await getTools();
  if (!ytdlp.available) throw new Error(ytdlp.error ?? "yt-dlp was not found");

  const url = plan.source.url ?? `https://www.youtube.com/watch?v=${plan.source.videoId ?? ""}`;
  await log(plan.id, "info", `Downloading ${url} with ${ytdlp.label}`);

  const args = [
    ...ytdlp.args,
    "--no-playlist",
    "--newline",
    "--no-color",
    "--no-warnings",
    "--progress",
    "-f",
    "bv*[ext=mp4][height<=1080]+ba[ext=m4a]/b[ext=mp4][height<=1080]/bv*+ba/b",
    "--merge-output-format",
    "mp4",
    // Word-level captions: fetch the caption tracks (best effort).
    ...(plan.clip.subtitles
      ? ["--write-subs", "--write-auto-subs", "--sub-langs", env.subtitleLangs, "--sub-format", "json3"]
      : []),
    ...(ffmpeg.available && path.isAbsolute(ffmpeg.command)
      ? ["--ffmpeg-location", ffmpeg.command]
      : []),
    "-o",
    "source.%(ext)s",
    url,
  ];

  const result = await runProcess(ytdlp.command, args, {
    cwd: workDir,
    onLine: (line) => {
      const match = /\[download\]\s+([\d.]+)%/.exec(line);
      if (match) void setProgress(plan.id, Number(match[1]) / 100);
    },
  });

  if (result.code !== 0) {
    throw new Error(`yt-dlp failed (exit ${result.code}): ${tail(result.stderr || result.stdout)}`);
  }

  const files = await fs.readdir(workDir);
  const source = files.find((file) => /^source\.(mp4|mkv|webm|mov)$/i.test(file));
  if (!source) throw new Error("Download finished but no source file was found");
  return path.join(workDir, source);
}

async function cutClip(plan: ClipPlan, sourceFile: string, workDir: string): Promise<void> {
  const { ffmpeg, ffmpegDrawtext, ffmpegAss } = await getTools();
  if (!ffmpeg.available) throw new Error(ffmpeg.error ?? "ffmpeg was not found");

  const duration = plan.clip.endSec - plan.clip.startSec;
  await setStatus(plan.id, "cutting", `Cutting ${duration.toFixed(1)}s clip (${plan.clip.fit})`);

  const caption = await prepareCaption(plan, workDir, ffmpegDrawtext);
  const subtitles = await prepareSubtitles(
    plan,
    sourceFile,
    workDir,
    ffmpeg.command,
    ffmpegAss,
  );
  const overlays = [caption, subtitles].filter(Boolean).join(",");
  const args = [
    "-hide_banner",
    "-y",
    "-ss",
    String(plan.clip.startSec),
    "-t",
    String(duration),
    "-i",
    sourceFile,
  ];

  if (plan.clip.fit === "blur") {
    args.push("-filter_complex", blurFilter(overlays), "-map", "[v]", "-map", "0:a?");
  } else {
    args.push("-vf", cropFilter(overlays), "-map", "0:v:0", "-map", "0:a?");
  }

  args.push(
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "21",
    "-pix_fmt",
    "yuv420p",
    "-r",
    "30",
    "-c:a",
    "aac",
    "-b:a",
    "128k",
    "-ac",
    "2",
    "-movflags",
    "+faststart",
    "-progress",
    "pipe:1",
    "-nostats",
    "output.mp4",
  );

  const result = await runProcess(ffmpeg.command, args, {
    cwd: workDir,
    onLine: (line) => {
      const match = /^out_time_(?:us|ms)=(\d+)/.exec(line);
      if (match) void setProgress(plan.id, Number(match[1]) / (duration * 1_000_000));
    },
  });

  if (result.code !== 0) {
    throw new Error(`ffmpeg failed (exit ${result.code}): ${tail(result.stderr)}`);
  }

  const outputFile = path.join(workDir, "output.mp4");
  const stat = await fs.stat(outputFile);
  if (stat.size === 0) throw new Error("ffmpeg produced an empty file");

  let poster: string | undefined;
  try {
    const posterResult = await runProcess(
      ffmpeg.command,
      [
        "-hide_banner",
        "-y",
        "-ss",
        String(Math.min(2, duration / 2)),
        "-i",
        "output.mp4",
        "-frames:v",
        "1",
        "-vf",
        "scale=360:-2",
        "-q:v",
        "4",
        "poster.jpg",
      ],
      { cwd: workDir, timeoutMs: 60_000 },
    );
    if (posterResult.code === 0) poster = "poster.jpg";
  } catch {
    // A missing poster is cosmetic only.
  }

  const actualDuration = (await probeDuration(ffmpeg.command, outputFile)) ?? duration;
  lastProgress.delete(plan.id);

  await updatePlan(plan.id, (current) => {
    current.status = "ready";
    current.error = undefined;
    current.progress = undefined;
    current.output = {
      file: "output.mp4",
      ...(poster ? { poster } : {}),
      sizeBytes: stat.size,
      durationSec: Math.round(actualDuration * 10) / 10,
    };
  });
  await appendPlanLog(
    plan.id,
    "info",
    `Clip ready: ${formatBytes(stat.size)}, ${actualDuration.toFixed(1)}s`,
  );
  await appendActivity({
    level: "info",
    message: `Clip ready: ${plan.clip.title}`,
    planId: plan.id,
  });
}

/* -------------------------------------------------------------------------- */
/* Public API                                                                 */
/* -------------------------------------------------------------------------- */

async function prepareCore(id: string): Promise<void> {
  const plan = await getPlan(id);
  if (!plan) throw new Error("Plan not found");
  if (plan.demo) throw new Error(DEMO_PLAN_ERROR);
  if (!plan.rightsConfirmed) {
    throw new Error("Rights confirmation is required before processing");
  }

  const workDir = planWorkDir(id);
  await fs.mkdir(workDir, { recursive: true });

  try {
    if (plan.source.type === "youtube") {
      await setStatus(id, "downloading", "Starting download");
    }
    const sourceFile = await downloadSource(plan, workDir);
    await cutClip(plan, sourceFile, workDir);
  } catch (error) {
    // Partial downloads are useless and would be re-downloaded on retry.
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => undefined);
    await fail(id, error);
  }
}

async function publishCore(id: string): Promise<void> {
  const plan = await getPlan(id);
  if (!plan) throw new Error("Plan not found");
  if (plan.demo) throw new Error(DEMO_PLAN_ERROR);
  if (!plan.rightsConfirmed) {
    throw new Error("Rights confirmation is required before publishing");
  }
  if (!plan.output) throw new Error("The clip has not been rendered yet");

  const file = path.join(planWorkDir(id), plan.output.file);

  try {
    try {
      await fs.access(file);
    } catch {
      throw new Error("The rendered clip is missing on disk. Render the plan again.");
    }
    await setStatus(id, "publishing", `Uploading "${plan.clip.title}"`);
    const result = await uploadClip(
      {
        filePath: file,
        title: withShortsTag(plan.clip.title),
        description: plan.clip.description,
        tags: plan.clip.tags,
        privacy: plan.clip.privacy,
      },
      (fraction) => void setProgress(id, fraction),
    );
    lastProgress.delete(id);
    await updatePlan(id, (current) => {
      current.status = "published";
      current.error = undefined;
      current.progress = undefined;
      current.published = {
        videoId: result.videoId,
        url: result.url,
        publishedAt: new Date().toISOString(),
      };
    });
    await appendPlanLog(id, "info", `Published: ${result.url}`);
    await appendActivity({ level: "info", message: `Published: ${plan.clip.title}`, planId: id });
  } catch (error) {
    await fail(id, error);
  }
}

/** True when the plan has a rendered clip that is still on disk. */
export async function outputExists(plan: ClipPlan): Promise<boolean> {
  if (!plan.output) return false;
  try {
    await fs.access(path.join(planWorkDir(plan.id), plan.output.file));
    return true;
  } catch {
    return false;
  }
}

/** Download + cut. Resolves when the clip is ready (or the plan has failed). */
export async function preparePlan(id: string): Promise<void> {
  return track(id, "prepare", () => prepareCore(id));
}

/** Upload a rendered clip. Resolves when the plan is published (or failed). */
export async function publishPlan(id: string): Promise<void> {
  return track(id, "publish", () => publishCore(id));
}

/** prepare | publish | auto (prepare when needed, then publish). */
export async function runPlan(id: string, mode: JobKind): Promise<void> {
  if (mode === "prepare") return preparePlan(id);
  if (mode === "publish") return publishPlan(id);

  return track(id, "auto", async () => {
    const plan = await getPlan(id);
    if (!plan) throw new Error("Plan not found");
    if (plan.status !== "ready" || !(await outputExists(plan))) {
      await prepareCore(id);
    }
    const refreshed = await getPlan(id);
    if (refreshed?.status === "ready") {
      await publishCore(id);
    }
  });
}
