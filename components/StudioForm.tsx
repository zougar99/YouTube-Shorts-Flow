"use client";

import { AlertCircle, Calendar, Check, Link2, Scissors } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  formatDateTime,
  formatDuration,
  parseTags,
  parseTimecode,
  toLocalInputValue,
} from "@/lib/format";
import { zonedTimeToUtc } from "@/lib/schedule";
import type {
  ClipPlan,
  DefaultsSettings,
  FitMode,
  Privacy,
  SourceType,
  VideoSummary,
} from "@/lib/types";
import { extractVideoId, MAX_SHORT_SECONDS } from "@/lib/validate";
import { buttonStyles } from "./ui";

type ScheduleMode = "slot" | "manual" | "none";

interface StudioFormProps {
  videos: VideoSummary[];
  initialVideoId?: string;
  initialPlan?: ClipPlan;
  defaults: DefaultsSettings;
  nextSlot: string | null;
  timeZone: string;
  canDownload: boolean;
}

function localInputToIso(value: string, timeZone: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!match) return null;
  const date = zonedTimeToUtc(
    Number(match[1]),
    Number(match[2]),
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
    timeZone,
  );
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function StudioForm({
  videos,
  initialVideoId,
  initialPlan,
  defaults,
  nextSlot,
  timeZone,
  canDownload,
}: StudioFormProps) {
  const router = useRouter();
  const editing = Boolean(initialPlan);

  const [sourceType, setSourceType] = useState<SourceType>(initialPlan?.source.type ?? "youtube");
  const [videoId, setVideoId] = useState(
    initialPlan?.source.videoId ?? initialVideoId ?? videos[0]?.id ?? "",
  );
  const [url, setUrl] = useState("");
  const [localPath, setLocalPath] = useState(initialPlan?.source.path ?? "");
  const [start, setStart] = useState(
    initialPlan ? formatDuration(initialPlan.clip.startSec) : "0:00",
  );
  const [end, setEnd] = useState(
    initialPlan
      ? formatDuration(initialPlan.clip.endSec)
      : formatDuration(defaults.clipSeconds),
  );
  const [fit, setFit] = useState<FitMode>(initialPlan?.clip.fit ?? defaults.fit);
  const [caption, setCaption] = useState(initialPlan?.clip.caption ?? "");
  const [title, setTitle] = useState(initialPlan?.clip.title ?? "");
  const [description, setDescription] = useState(initialPlan?.clip.description ?? "");
  const [tags, setTags] = useState(initialPlan?.clip.tags.join(" ") ?? "");
  const [privacy, setPrivacy] = useState<Privacy>(initialPlan?.clip.privacy ?? defaults.privacy);
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>(
    initialPlan?.scheduledAt ? "manual" : "slot",
  );
  const [manualSchedule, setManualSchedule] = useState(
    initialPlan?.scheduledAt
      ? toLocalInputValue(initialPlan.scheduledAt, timeZone)
      : nextSlot
        ? toLocalInputValue(nextSlot, timeZone)
        : "",
  );
  const [rights, setRights] = useState(initialPlan?.rightsConfirmed ?? true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedVideo = useMemo(
    () => videos.find((video) => video.id === videoId),
    [videos, videoId],
  );
  const urlVideoId = useMemo(() => (url.trim() ? extractVideoId(url) : null), [url]);
  const effectiveVideoId = url.trim() ? urlVideoId : videoId;
  const duration = selectedVideo?.durationSec ?? initialPlan?.source.durationSec ?? 0;

  const startSec = parseTimecode(start) ?? 0;
  const endSec = parseTimecode(end) ?? 0;
  const length = endSec - startSec;

  const problems: string[] = [];
  if (sourceType === "youtube" && !effectiveVideoId) {
    problems.push(url.trim() ? "This does not look like a YouTube video URL." : "Choose a source video.");
  }
  if (sourceType === "local" && !localPath.trim()) {
    problems.push("Enter the absolute path of the video file.");
  }
  if (length <= 0) problems.push("The end time must be after the start time.");
  if (length > MAX_SHORT_SECONDS) problems.push("A Short cannot be longer than 3:00.");
  if (duration > 0 && endSec > duration) problems.push("The end time is past the end of the source.");
  if (!title.trim()) problems.push("Give the Short a title.");
  if (!rights) problems.push("Confirm that you own the rights to this content.");

  const submit = async (approve: boolean) => {
    setError(null);
    if (problems.length > 0) {
      setError(problems[0]);
      return;
    }

    let scheduledAt: string | null = null;
    if (scheduleMode === "slot") {
      scheduledAt = nextSlot;
    } else if (scheduleMode === "manual") {
      scheduledAt = localInputToIso(manualSchedule, timeZone);
      if (!scheduledAt) {
        setError("Pick a valid date and time.");
        return;
      }
    }

    const payload = {
      source:
        sourceType === "youtube"
          ? {
              type: "youtube",
              videoId: effectiveVideoId as string,
              title: selectedVideo?.title ?? initialPlan?.source.title ?? "YouTube video",
              thumbnail: selectedVideo?.thumbnail ?? initialPlan?.source.thumbnail,
              durationSec: duration || undefined,
            }
          : {
              type: "local",
              path: localPath.trim(),
              title: localPath.trim().split(/[\\/]/).pop() ?? "Local file",
            },
      clip: {
        startSec,
        endSec,
        fit,
        title: title.trim(),
        description,
        tags: parseTags(tags),
        privacy,
        caption: caption.trim(),
      },
      rightsConfirmed: rights,
      scheduledAt,
    };

    setSubmitting(true);
    try {
      const response = await fetch(editing ? `/api/plans/${initialPlan?.id}` : "/api/plans", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await response.json()) as { plan?: ClipPlan; error?: string };
      if (!response.ok || !data.plan) {
        setError(data.error ?? "Could not save the plan.");
        return;
      }
      if (approve && data.plan.status === "draft") {
        await fetch(`/api/plans/${data.plan.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "approve" }),
        });
      }
      router.push("/queue");
      router.refresh();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    "w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none placeholder:text-zinc-500 focus:border-zinc-600";
  const labelClass = "mb-1.5 block text-xs font-medium text-zinc-300";

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="space-y-6">
        {/* Source */}
        <section className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
          <h2 className="text-sm font-semibold">1. Source</h2>
          <div className="mt-3 flex gap-2">
            {(["youtube", "local"] as const).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setSourceType(type)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  sourceType === type
                    ? "border-red-500/60 bg-red-500/10 text-red-200"
                    : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {type === "youtube" ? "YouTube video" : "Local file"}
              </button>
            ))}
          </div>

          {sourceType === "youtube" ? (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="studio-video">
                  From your channel
                </label>
                <select
                  id="studio-video"
                  value={videoId}
                  onChange={(event) => {
                    setVideoId(event.target.value);
                    setUrl("");
                  }}
                  className={inputClass}
                >
                  {videos.length === 0 ? <option value="">No videos loaded</option> : null}
                  {videos.map((video) => (
                    <option key={video.id} value={video.id}>
                      {video.title} ({formatDuration(video.durationSec)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass} htmlFor="studio-url">
                  …or paste a URL
                </label>
                <div className="relative">
                  <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  <input
                    id="studio-url"
                    type="url"
                    value={url}
                    onChange={(event) => setUrl(event.target.value)}
                    placeholder="https://www.youtube.com/watch?v=…"
                    className={`${inputClass} pl-9`}
                  />
                </div>
                {url.trim() && !urlVideoId ? (
                  <p className="mt-1 text-xs text-red-400">Not a valid YouTube video URL.</p>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="mt-4">
              <label className={labelClass} htmlFor="studio-path">
                Absolute path on the server
              </label>
              <input
                id="studio-path"
                type="text"
                value={localPath}
                onChange={(event) => setLocalPath(event.target.value)}
                placeholder="C:\Videos\my-video.mp4 or /home/me/videos/my-video.mp4"
                className={inputClass}
              />
              <p className="mt-1 text-xs text-zinc-500">
                Use this when you already have the original file: nothing is downloaded.
              </p>
            </div>
          )}

          {sourceType === "youtube" && !canDownload ? (
            <p className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              Clip download is disabled (ENABLE_CLIP_DOWNLOAD). You can still create and schedule
              plans, but rendering will fail until it is enabled in .env.local.
            </p>
          ) : null}
        </section>

        {/* Timing */}
        <section className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
          <h2 className="text-sm font-semibold">2. Timing</h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelClass} htmlFor="studio-start">
                Start (m:ss)
              </label>
              <input
                id="studio-start"
                type="text"
                inputMode="numeric"
                value={start}
                onChange={(event) => setStart(event.target.value)}
                onBlur={() => setStart(formatDuration(startSec))}
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="studio-end">
                End (m:ss)
              </label>
              <input
                id="studio-end"
                type="text"
                inputMode="numeric"
                value={end}
                onChange={(event) => setEnd(event.target.value)}
                onBlur={() => setEnd(formatDuration(endSec))}
                className={`${inputClass} font-mono`}
              />
            </div>
          </div>

          {duration > 0 ? (
            <div className="mt-4 space-y-2">
              <input
                type="range"
                min={0}
                max={Math.floor(duration)}
                value={Math.min(Math.floor(startSec), Math.floor(duration))}
                onChange={(event) => setStart(formatDuration(Number(event.target.value)))}
                aria-label="Start time"
                className="w-full accent-red-500"
              />
              <input
                type="range"
                min={0}
                max={Math.floor(duration)}
                value={Math.min(Math.floor(endSec), Math.floor(duration))}
                onChange={(event) => setEnd(formatDuration(Number(event.target.value)))}
                aria-label="End time"
                className="w-full accent-red-500"
              />
            </div>
          ) : null}

          <p className="mt-3 text-xs text-zinc-400">
            Clip length:{" "}
            <span className={length > MAX_SHORT_SECONDS || length <= 0 ? "text-red-400" : "text-zinc-100"}>
              {formatDuration(Math.max(0, length))}
            </span>
            {length > 60 && length <= MAX_SHORT_SECONDS
              ? " · longer than 60s, still valid for Shorts (max 3:00)"
              : ""}
            {duration > 0 ? ` · source is ${formatDuration(duration)}` : ""}
          </p>
        </section>

        {/* Format */}
        <section className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
          <h2 className="text-sm font-semibold">3. Format</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {(["crop", "blur"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFit(mode)}
                className={`rounded-lg border p-3 text-left transition ${
                  fit === mode
                    ? "border-red-500/60 bg-red-500/10"
                    : "border-zinc-800 bg-zinc-900 hover:border-zinc-700"
                }`}
              >
                <p className="text-sm font-medium text-zinc-100">
                  {mode === "crop" ? "Center crop" : "Blur background"}
                </p>
                <p className="mt-1 text-xs text-zinc-400">
                  {mode === "crop"
                    ? "Fill the 9:16 frame, trimming the sides."
                    : "Keep the whole frame over a blurred copy."}
                </p>
              </button>
            ))}
          </div>
          <div className="mt-4">
            <label className={labelClass} htmlFor="studio-caption">
              Caption burned into the clip (optional, max 120 characters)
            </label>
            <input
              id="studio-caption"
              type="text"
              maxLength={120}
              value={caption}
              onChange={(event) => setCaption(event.target.value)}
              placeholder="EDIT FASTER"
              className={inputClass}
            />
          </div>
        </section>

        {/* Metadata */}
        <section className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
          <h2 className="text-sm font-semibold">4. Title &amp; description</h2>
          <div className="mt-3 space-y-4">
            <div>
              <label className={labelClass} htmlFor="studio-title">
                Title ({title.length}/100)
              </label>
              <input
                id="studio-title"
                type="text"
                maxLength={100}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="The 30-second rule that sped up my edits"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="studio-description">
                Description
              </label>
              <textarea
                id="studio-description"
                rows={4}
                maxLength={5000}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Short description, links, hashtags…"
                className={inputClass}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="studio-tags">
                  Tags (space or comma separated)
                </label>
                <input
                  id="studio-tags"
                  type="text"
                  value={tags}
                  onChange={(event) => setTags(event.target.value)}
                  placeholder="editing workflow productivity"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="studio-privacy">
                  Visibility
                </label>
                <select
                  id="studio-privacy"
                  value={privacy}
                  onChange={(event) => setPrivacy(event.target.value as Privacy)}
                  className={inputClass}
                >
                  <option value="private">Private</option>
                  <option value="unlisted">Unlisted</option>
                  <option value="public">Public</option>
                </select>
              </div>
            </div>
          </div>
        </section>

        {/* Schedule */}
        <section className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
          <h2 className="text-sm font-semibold">5. Schedule</h2>
          <div className="mt-3 space-y-2">
            <label className="flex cursor-pointer items-start gap-2 text-sm text-zinc-300">
              <input
                type="radio"
                name="schedule"
                checked={scheduleMode === "slot"}
                onChange={() => setScheduleMode("slot")}
                className="mt-1 accent-red-500"
              />
              <span>
                Next free slot
                <span className="block text-xs text-zinc-500">
                  {nextSlot ? formatDateTime(nextSlot, timeZone) : "No free slot this week"} ({timeZone})
                </span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2 text-sm text-zinc-300">
              <input
                type="radio"
                name="schedule"
                checked={scheduleMode === "manual"}
                onChange={() => setScheduleMode("manual")}
                className="mt-1 accent-red-500"
              />
              <span className="flex-1">
                Pick a date and time
                <input
                  type="datetime-local"
                  value={manualSchedule}
                  onChange={(event) => setManualSchedule(event.target.value)}
                  disabled={scheduleMode !== "manual"}
                  className={`${inputClass} mt-2 max-w-xs`}
                />
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2 text-sm text-zinc-300">
              <input
                type="radio"
                name="schedule"
                checked={scheduleMode === "none"}
                onChange={() => setScheduleMode("none")}
                className="mt-1 accent-red-500"
              />
              <span>
                Do not schedule
                <span className="block text-xs text-zinc-500">Publish manually from the queue.</span>
              </span>
            </label>
          </div>
        </section>
      </div>

      {/* Right column: preview + submit */}
      <div className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
          <p className="text-xs font-medium text-zinc-400">Preview</p>
          <div className="relative mx-auto mt-3 aspect-[9/16] w-48 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
            {sourceType === "youtube" && (selectedVideo?.thumbnail || initialPlan?.source.thumbnail) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={selectedVideo?.thumbnail ?? initialPlan?.source.thumbnail}
                alt=""
                className={`h-full w-full object-cover ${fit === "blur" ? "scale-75 blur-md opacity-60" : ""}`}
              />
            ) : null}
            {fit === "blur" && sourceType === "youtube" && selectedVideo?.thumbnail ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={selectedVideo.thumbnail}
                alt=""
                className="absolute inset-x-0 top-1/2 w-full -translate-y-1/2"
              />
            ) : null}
            {caption ? (
              <p className="absolute inset-x-3 top-6 rounded bg-black/50 px-2 py-1 text-center text-xs font-bold uppercase tracking-wide text-white">
                {caption}
              </p>
            ) : null}
            <span className="absolute bottom-2 left-2 rounded bg-black/70 px-1.5 py-0.5 font-mono text-[11px] text-zinc-200">
              {formatDuration(startSec)} → {formatDuration(endSec)}
            </span>
          </div>
          <p className="mt-3 text-center text-xs text-zinc-500">
            Rough mock-up. The real frame is rendered by ffmpeg.
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
          <label className="flex cursor-pointer items-start gap-2 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={rights}
              onChange={(event) => setRights(event.target.checked)}
              className="mt-0.5 accent-red-500"
            />
            <span>
              I own this content (or am licensed to use it) and I am allowed to republish it as a
              Short.
            </span>
          </label>

          {error ? (
            <p className="mt-3 flex items-start gap-2 text-xs text-red-400">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {error}
            </p>
          ) : null}

          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => void submit(true)}
              disabled={submitting}
              className={buttonStyles.primary}
            >
              <Check className="h-4 w-4" />
              {editing ? "Save & approve" : "Create & approve"}
            </button>
            <button
              type="button"
              onClick={() => void submit(false)}
              disabled={submitting}
              className={buttonStyles.secondary}
            >
              {editing ? (
                <Calendar className="h-4 w-4" />
              ) : (
                <Scissors className="h-4 w-4" />
              )}
              {editing ? "Save as draft" : "Save as draft"}
            </button>
          </div>
          {problems.length > 0 ? (
            <ul className="mt-3 space-y-1 text-[11px] text-zinc-500">
              {problems.map((problem) => (
                <li key={problem}>• {problem}</li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </div>
  );
}
