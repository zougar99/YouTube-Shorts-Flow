"use client";

import {
  AlertCircle,
  Calendar,
  Check,
  Flame,
  Link2,
  Loader2,
  Scissors,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  formatDateTime,
  formatDuration,
  parseTags,
  parseTimecode,
  toLocalInputValue,
} from "@/lib/format";
import { findOverlaps, type ExistingClip } from "@/lib/duplicates";
import { zonedTimeToUtc } from "@/lib/schedule";
import type {
  ClipPlan,
  DefaultsSettings,
  FitMode,
  Highlight,
  Privacy,
  SourceType,
  VideoSummary,
} from "@/lib/types";
import { extractVideoId, MAX_SHORT_SECONDS } from "@/lib/validate";
import { buttonStyles, Card, CardHeader, inputStyles, labelStyles } from "./ui";

type ScheduleMode = "slot" | "manual" | "none";

export interface StudioPrefill {
  title?: string;
  description?: string;
  tags?: string;
  caption?: string;
  start?: string;
  end?: string;
}

interface StudioFormProps {
  videos: VideoSummary[];
  initialVideoId?: string;
  initialPlan?: ClipPlan;
  prefill?: StudioPrefill;
  defaults: DefaultsSettings;
  nextSlot: string | null;
  timeZone: string;
  canDownload: boolean;
  subtitlesSupported: boolean;
  aiConfigured: boolean;
  /** Clips already planned or published, used to warn about overlapping ranges. */
  existingPlans: ExistingClip[];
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
  prefill,
  defaults,
  nextSlot,
  timeZone,
  canDownload,
  subtitlesSupported,
  aiConfigured,
  existingPlans,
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
    initialPlan
      ? formatDuration(initialPlan.clip.startSec)
      : prefill?.start ?? "0:00",
  );
  const [end, setEnd] = useState(
    initialPlan
      ? formatDuration(initialPlan.clip.endSec)
      : prefill?.end ?? formatDuration(defaults.clipSeconds),
  );
  const [fit, setFit] = useState<FitMode>(initialPlan?.clip.fit ?? defaults.fit);
  const [caption, setCaption] = useState(initialPlan?.clip.caption ?? prefill?.caption ?? "");
  const [subtitles, setSubtitles] = useState(initialPlan?.clip.subtitles === true);
  const [script, setScript] = useState(initialPlan?.clip.script ?? "");
  const [title, setTitle] = useState(initialPlan?.clip.title ?? prefill?.title ?? "");
  const [description, setDescription] = useState(
    initialPlan?.clip.description ?? prefill?.description ?? "",
  );
  const [tags, setTags] = useState(
    initialPlan?.clip.tags.join(" ") ?? prefill?.tags ?? "",
  );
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

  const [highlights, setHighlights] = useState<Highlight[] | null>(null);
  const [highlightsBusy, setHighlightsBusy] = useState(false);
  const [highlightsNote, setHighlightsNote] = useState<string | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchError, setBatchError] = useState<string | null>(null);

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

  const overlapSource = useMemo(
    () =>
      sourceType === "youtube"
        ? { type: "youtube" as const, videoId: effectiveVideoId ?? undefined }
        : { type: "local" as const, path: localPath.trim() },
    [sourceType, effectiveVideoId, localPath],
  );
  const overlapsFor = (from: number, to: number) =>
    findOverlaps(overlapSource, from, to, existingPlans, { excludeId: initialPlan?.id });
  const overlaps = useMemo(
    () => overlapsFor(startSec, endSec),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [overlapSource, startSec, endSec, existingPlans, initialPlan?.id],
  );
  const usableHighlights = useMemo(
    () => (highlights ?? []).filter((highlight) => overlapsFor(highlight.startSec, highlight.endSec).length === 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [highlights, overlapSource, existingPlans, initialPlan?.id],
  );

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

  const findHighlights = async () => {
    if (!effectiveVideoId || highlightsBusy) return;
    setHighlightsBusy(true);
    setHighlightsNote(null);
    try {
      const wanted = Math.max(15, Math.min(MAX_SHORT_SECONDS, Math.round(length) || 45));
      const query = new URLSearchParams({
        videoId: effectiveVideoId,
        length: String(wanted),
        count: "3",
      });
      if (duration > 0) query.set("duration", String(Math.round(duration)));
      const response = await fetch(`/api/youtube/highlights?${query.toString()}`);
      const data = (await response.json().catch(() => ({}))) as {
        highlights?: Highlight[];
        error?: string;
      };
      if (data.error) {
        setHighlights(null);
        setHighlightsNote(data.error);
      } else if (!data.highlights || data.highlights.length === 0) {
        setHighlights([]);
        setHighlightsNote("No clear highlight was found in the retention curve.");
      } else {
        setHighlights(data.highlights);
      }
    } catch {
      setHighlightsNote("Could not load the retention curve.");
    } finally {
      setHighlightsBusy(false);
    }
  };

  /** Creates one draft plan per suggested moment (AI-written titles when available). */
  const createBatch = async () => {
    if (!highlights || !selectedVideo || batchBusy) return;
    if (usableHighlights.length === 0) {
      setBatchError("These moments are already planned.");
      return;
    }
    setBatchBusy(true);
    setBatchError(null);
    try {
      for (const highlight of usableHighlights) {
        let clipTitle = `${selectedVideo.title.slice(0, 70)} — ${formatDuration(highlight.startSec)}`;
        let clipDescription = "";
        let clipTags: string[] = [];
        if (aiConfigured) {
          try {
            const response = await fetch("/api/ai/generate", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                task: "metadata",
                input: {
                  title: selectedVideo.title,
                  description: selectedVideo.description,
                  durationSec: selectedVideo.durationSec,
                  startSec: Math.round(highlight.startSec),
                  endSec: Math.round(highlight.endSec),
                },
              }),
            });
            if (response.ok) {
              const data = (await response.json()) as {
                result?: { titles?: string[]; description?: string; tags?: string[] };
              };
              clipTitle = data.result?.titles?.[0]?.slice(0, 100) || clipTitle;
              clipDescription = data.result?.description ?? "";
              clipTags = data.result?.tags ?? [];
            }
          } catch {
            // Keep the fallback title for this clip.
          }
        }
        const response = await fetch("/api/plans", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            source: {
              type: "youtube",
              videoId: selectedVideo.id,
              title: selectedVideo.title,
              thumbnail: selectedVideo.thumbnail,
              durationSec: selectedVideo.durationSec,
            },
            clip: {
              startSec: Math.round(highlight.startSec),
              endSec: Math.round(highlight.endSec),
              fit,
              title: clipTitle,
              description: clipDescription,
              tags: clipTags,
              privacy,
              caption: "",
              subtitles,
              script: "",
            },
            rightsConfirmed: rights,
            scheduledAt: null,
          }),
        });
        if (!response.ok) {
          const data = (await response.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error ?? "Could not create the drafts");
        }
      }
      router.push("/queue");
      router.refresh();
    } catch (caught) {
      setBatchError(caught instanceof Error ? caught.message : "Could not create the drafts");
    } finally {
      setBatchBusy(false);
    }
  };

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
        subtitles,
        script: script.trim(),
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

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="space-y-6">
        {/* Source */}
        <Card>
          <CardHeader
            title="1. Source"
            description="One of your videos, a YouTube URL or a file already on the server."
            action={
              <Link href="/ai" className={buttonStyles.small}>
                <Sparkles className="h-3.5 w-3.5" />
                AI Studio
              </Link>
            }
          />
          <div className="p-4">
            <div className="flex gap-2">
              {(["youtube", "local"] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setSourceType(type)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                    sourceType === type
                      ? "border-brand bg-brand/10 text-brand-soft"
                      : "border-line bg-bg text-muted hover:text-fg"
                  }`}
                >
                  {type === "youtube" ? "YouTube video" : "Local file"}
                </button>
              ))}
            </div>

            {sourceType === "youtube" ? (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={labelStyles} htmlFor="studio-video">
                    From your channel
                  </label>
                  <select
                    id="studio-video"
                    value={videoId}
                    onChange={(event) => {
                      setVideoId(event.target.value);
                      setUrl("");
                      setHighlights(null);
                      setHighlightsNote(null);
                    }}
                    className={inputStyles}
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
                  <label className={labelStyles} htmlFor="studio-url">
                    …or paste a URL
                  </label>
                  <div className="relative">
                    <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
                    <input
                      id="studio-url"
                      type="url"
                      value={url}
                      onChange={(event) => {
                        setUrl(event.target.value);
                        setHighlights(null);
                        setHighlightsNote(null);
                      }}
                      placeholder="https://www.youtube.com/watch?v=…"
                      className={`${inputStyles} pl-9`}
                    />
                  </div>
                  {url.trim() && !urlVideoId ? (
                    <p className="mt-1 text-xs text-danger-soft">Not a valid YouTube video URL.</p>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="mt-4">
                <label className={labelStyles} htmlFor="studio-path">
                  Absolute path on the server
                </label>
                <input
                  id="studio-path"
                  type="text"
                  value={localPath}
                  onChange={(event) => setLocalPath(event.target.value)}
                  placeholder="C:\Videos\my-video.mp4 or /home/me/videos/my-video.mp4"
                  className={inputStyles}
                />
                <p className="mt-1 text-xs text-subtle">
                  Use this when you already have the original file: nothing is downloaded.
                </p>
              </div>
            )}

            {sourceType === "youtube" && !canDownload ? (
              <p className="mt-3 rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-xs text-warn-soft">
                Clip download is disabled (ENABLE_CLIP_DOWNLOAD). You can still create and schedule
                plans, but rendering will fail until it is enabled in .env.local.
              </p>
            ) : null}
          </div>
        </Card>

        {/* Timing */}
        <Card>
          <CardHeader
            title="2. Timing"
            description="Pick the moment to cut, or let the retention curve suggest the best ones."
            action={
              sourceType === "youtube" ? (
                <button
                  type="button"
                  onClick={() => void findHighlights()}
                  disabled={highlightsBusy || !effectiveVideoId}
                  className={buttonStyles.small}
                >
                  {highlightsBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Flame className="h-3.5 w-3.5" />
                  )}
                  Best moments
                </button>
              ) : null
            }
          />
          <div className="p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelStyles} htmlFor="studio-start">
                  Start (m:ss)
                </label>
                <input
                  id="studio-start"
                  type="text"
                  inputMode="numeric"
                  value={start}
                  onChange={(event) => setStart(event.target.value)}
                  onBlur={() => setStart(formatDuration(startSec))}
                  className={`${inputStyles} font-mono`}
                />
              </div>
              <div>
                <label className={labelStyles} htmlFor="studio-end">
                  End (m:ss)
                </label>
                <input
                  id="studio-end"
                  type="text"
                  inputMode="numeric"
                  value={end}
                  onChange={(event) => setEnd(event.target.value)}
                  onBlur={() => setEnd(formatDuration(endSec))}
                  className={`${inputStyles} font-mono`}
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

            <p className="mt-3 text-xs text-muted">
              Clip length:{" "}
              <span
                className={
                  length > MAX_SHORT_SECONDS || length <= 0 ? "text-danger-soft" : "text-fg"
                }
              >
                {formatDuration(Math.max(0, length))}
              </span>
              {length > 60 && length <= MAX_SHORT_SECONDS
                ? " · longer than 60s, still valid for Shorts (max 3:00)"
                : ""}
              {duration > 0 ? ` · source is ${formatDuration(duration)}` : ""}
            </p>

            {overlaps.length > 0 ? (
              <div className="mt-3 rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-xs text-warn-soft">
                <p className="font-medium">
                  This range overlaps {overlaps.length === 1 ? "an existing clip" : `${overlaps.length} existing clips`}:
                </p>
                <ul className="mt-1 space-y-0.5">
                  {overlaps.map((overlap) => (
                    <li key={overlap.id}>
                      {overlap.title} · {formatDuration(overlap.startSec)} →{" "}
                      {formatDuration(overlap.endSec)} ({overlap.status})
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {highlightsNote ? <p className="mt-3 text-xs text-muted">{highlightsNote}</p> : null}

            {highlights && highlights.length > 0 ? (
              <>
                <ul className="mt-3 space-y-2">
                  {highlights.map((highlight) => {
                    const taken = overlapsFor(highlight.startSec, highlight.endSec).length > 0;
                    return (
                      <li key={`${highlight.startSec}-${highlight.endSec}`}>
                        <button
                          type="button"
                          onClick={() => {
                            setStart(formatDuration(highlight.startSec));
                            setEnd(formatDuration(highlight.endSec));
                          }}
                          className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition ${
                            taken
                              ? "border-line bg-bg opacity-60 hover:border-line-strong"
                              : "border-line bg-bg hover:border-brand"
                          }`}
                        >
                          <span className="font-mono text-xs text-fg">
                            {formatDuration(highlight.startSec)} → {formatDuration(highlight.endSec)}
                          </span>
                          <span className="text-xs text-muted">
                            {taken ? "already planned · " : ""}
                            {Math.round(highlight.score * 100)}% still watching
                            {highlight.lift > 0
                              ? ` (+${Math.round(highlight.lift * 100)} pts vs the video)`
                              : ""}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void createBatch()}
                    disabled={batchBusy || !rights || !selectedVideo}
                    className={buttonStyles.secondary}
                  >
                    {batchBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    Create {usableHighlights.length} draft{usableHighlights.length === 1 ? "" : "s"}
                  </button>
                  <span className="text-xs text-subtle">
                    {aiConfigured
                      ? "Titles are written by the AI provider."
                      : "Plain titles for now: connect an AI provider to write them."}
                  </span>
                </div>
                {batchError ? <p className="mt-2 text-xs text-danger-soft">{batchError}</p> : null}
              </>
            ) : null}
          </div>
        </Card>

        {/* Format */}
        <Card>
          <CardHeader title="3. Format" description="How the horizontal source becomes a 9:16 frame." />
          <div className="p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              {(["crop", "blur"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFit(mode)}
                  className={`rounded-lg border p-3 text-left transition ${
                    fit === mode
                      ? "border-brand bg-brand/10"
                      : "border-line bg-bg hover:border-line-strong"
                  }`}
                >
                  <p className="text-sm font-medium text-fg">
                    {mode === "crop" ? "Center crop" : "Blur background"}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {mode === "crop"
                      ? "Fill the 9:16 frame, trimming the sides."
                      : "Keep the whole frame over a blurred copy."}
                  </p>
                </button>
              ))}
            </div>

            <div className="mt-4">
              <label className={labelStyles} htmlFor="studio-caption">
                Title burned into the top of the clip (optional, max 120 characters)
              </label>
              <input
                id="studio-caption"
                type="text"
                maxLength={120}
                value={caption}
                onChange={(event) => setCaption(event.target.value)}
                placeholder="EDIT FASTER"
                className={inputStyles}
              />
            </div>

            <label className="mt-4 flex cursor-pointer items-start gap-2 text-sm text-fg-soft">
              <input
                type="checkbox"
                checked={subtitles}
                onChange={(event) => setSubtitles(event.target.checked)}
                className="mt-1 accent-red-500"
              />
              <span>
                Word-level captions
                <span className="block text-xs text-subtle">
                  Words appear a few at a time and the one being spoken is highlighted. The captions
                  of the source video are used when YouTube provides them.
                </span>
              </span>
            </label>

            {subtitles ? (
              <div className="mt-3">
                <label className={labelStyles} htmlFor="studio-script">
                  Spoken text (used when the source has no captions)
                </label>
                <textarea
                  id="studio-script"
                  rows={3}
                  maxLength={3000}
                  value={script}
                  onChange={(event) => setScript(event.target.value)}
                  placeholder="Cut the dead air first, polish later."
                  className={inputStyles}
                />
                <p className="mt-1 text-xs text-subtle">
                  Without source captions, the words are timed on the pauses of the audio: the
                  result is approximate, so check the rendered clip.
                </p>
                {!subtitlesSupported ? (
                  <p className="mt-2 rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-xs text-warn-soft">
                    This ffmpeg build has no libass filter: captions will be skipped at render time.
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        </Card>

        {/* Metadata */}
        <Card>
          <CardHeader title="4. Title & description" description="What viewers see on YouTube." />
          <div className="space-y-4 p-4">
            <div>
              <label className={labelStyles} htmlFor="studio-title">
                Title ({title.length}/100)
              </label>
              <input
                id="studio-title"
                type="text"
                maxLength={100}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="The 30-second rule that sped up my edits"
                className={inputStyles}
              />
            </div>
            <div>
              <label className={labelStyles} htmlFor="studio-description">
                Description
              </label>
              <textarea
                id="studio-description"
                rows={4}
                maxLength={5000}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Short description, links, hashtags…"
                className={inputStyles}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelStyles} htmlFor="studio-tags">
                  Tags (space or comma separated)
                </label>
                <input
                  id="studio-tags"
                  type="text"
                  value={tags}
                  onChange={(event) => setTags(event.target.value)}
                  placeholder="editing workflow productivity"
                  className={inputStyles}
                />
              </div>
              <div>
                <label className={labelStyles} htmlFor="studio-privacy">
                  Visibility
                </label>
                <select
                  id="studio-privacy"
                  value={privacy}
                  onChange={(event) => setPrivacy(event.target.value as Privacy)}
                  className={inputStyles}
                >
                  <option value="private">Private</option>
                  <option value="unlisted">Unlisted</option>
                  <option value="public">Public</option>
                </select>
              </div>
            </div>
          </div>
        </Card>

        {/* Schedule */}
        <Card>
          <CardHeader title="5. Schedule" description="When the Short goes out." />
          <div className="space-y-2 p-4">
            <label className="flex cursor-pointer items-start gap-2 text-sm text-fg-soft">
              <input
                type="radio"
                name="schedule"
                checked={scheduleMode === "slot"}
                onChange={() => setScheduleMode("slot")}
                className="mt-1 accent-red-500"
              />
              <span>
                Next free slot
                <span className="block text-xs text-subtle">
                  {nextSlot ? formatDateTime(nextSlot, timeZone) : "No free slot this week"} (
                  {timeZone})
                </span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2 text-sm text-fg-soft">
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
                  className={`${inputStyles} mt-2 max-w-xs`}
                />
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2 text-sm text-fg-soft">
              <input
                type="radio"
                name="schedule"
                checked={scheduleMode === "none"}
                onChange={() => setScheduleMode("none")}
                className="mt-1 accent-red-500"
              />
              <span>
                Do not schedule
                <span className="block text-xs text-subtle">Publish manually from the queue.</span>
              </span>
            </label>
          </div>
        </Card>
      </div>

      {/* Right column: preview + submit */}
      <div className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <Card className="p-4">
          <p className="text-xs font-medium text-muted">Preview</p>
          <div className="relative mx-auto mt-3 aspect-[9/16] w-48 overflow-hidden rounded-xl border border-line bg-bg">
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
            {subtitles ? (
              <p className="absolute inset-x-3 bottom-16 text-center text-xs font-bold text-yellow-300 drop-shadow">
                word-level captions
              </p>
            ) : null}
            <span className="absolute bottom-2 left-2 rounded bg-black/70 px-1.5 py-0.5 font-mono text-[11px] text-fg-soft">
              {formatDuration(startSec)} → {formatDuration(endSec)}
            </span>
          </div>
          <p className="mt-3 text-center text-xs text-subtle">
            Rough mock-up. The real frame is rendered by ffmpeg.
          </p>
        </Card>

        <Card className="p-4">
          <label className="flex cursor-pointer items-start gap-2 text-xs text-fg-soft">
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
            <p className="mt-3 flex items-start gap-2 text-xs text-danger-soft">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {error}
            </p>
          ) : null}

          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => void submit(true)}
              disabled={submitting}
              className={`${buttonStyles.primary} justify-center`}
            >
              <Check className="h-4 w-4" />
              {editing ? "Save & approve" : "Create & approve"}
            </button>
            <button
              type="button"
              onClick={() => void submit(false)}
              disabled={submitting}
              className={`${buttonStyles.secondary} justify-center`}
            >
              {editing ? <Calendar className="h-4 w-4" /> : <Scissors className="h-4 w-4" />}
              Save as draft
            </button>
          </div>
          {problems.length > 0 ? (
            <ul className="mt-3 space-y-1 text-[11px] text-subtle">
              {problems.map((problem) => (
                <li key={problem}>• {problem}</li>
              ))}
            </ul>
          ) : null}
        </Card>
      </div>
    </div>
  );
}
