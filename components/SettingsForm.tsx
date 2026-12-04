"use client";

import { Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CAPTION_PRESET_LABELS, CAPTION_PRESETS } from "@/lib/captions";
import { parsePostHours } from "@/lib/schedule";
import type {
  CaptionPosition,
  CaptionPreset,
  FitMode,
  Privacy,
  Settings,
} from "@/lib/types";
import { buttonStyles } from "./ui";

const PREVIEW_WORDS = ["the", "active", "word", "is", "highlighted"];

const COMMON_TIMEZONES = [
  "UTC",
  "Africa/Casablanca",
  "Africa/Algiers",
  "Africa/Tunis",
  "Africa/Cairo",
  "Europe/Paris",
  "Europe/London",
  "Europe/Madrid",
  "Europe/Berlin",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "America/Sao_Paulo",
  "Asia/Dubai",
  "Asia/Riyadh",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
];

export function SettingsForm({ initial }: { initial: Settings }) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(initial.scheduler.enabled);
  const [dailyLimit, setDailyLimit] = useState(String(initial.scheduler.dailyPostLimit));
  const [postHours, setPostHours] = useState(initial.scheduler.postHours.join(", "));
  const [timezone, setTimezone] = useState(initial.scheduler.timezone);
  const [minGap, setMinGap] = useState(String(initial.scheduler.minGapMinutes));
  const [privacy, setPrivacy] = useState<Privacy>(initial.defaults.privacy);
  const [clipSeconds, setClipSeconds] = useState(String(initial.defaults.clipSeconds));
  const [fit, setFit] = useState<FitMode>(initial.defaults.fit);
  const [channelId, setChannelId] = useState(initial.channelId);
  const [preset, setPreset] = useState<CaptionPreset>(initial.captions.preset);
  const [fontSize, setFontSize] = useState(String(initial.captions.fontSize));
  const [wordsPerLine, setWordsPerLine] = useState(String(initial.captions.wordsPerLine));
  const [highlight, setHighlight] = useState(initial.captions.highlight);
  const [position, setPosition] = useState<CaptionPosition>(initial.captions.position);
  const [uppercase, setUppercase] = useState(initial.captions.uppercase);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const response = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scheduler: {
            enabled,
            dailyPostLimit: Number(dailyLimit),
            postHours: parsePostHours(postHours),
            timezone,
            minGapMinutes: Number(minGap),
          },
          defaults: { privacy, clipSeconds: Number(clipSeconds), fit },
          captions: {
            preset,
            fontSize: Number(fontSize),
            wordsPerLine: Number(wordsPerLine),
            highlight,
            position,
            uppercase,
          },
          channelId,
        }),
      });
      const data = (await response.json()) as { settings?: Settings; error?: string };
      if (!response.ok || !data.settings) {
        setError(data.error ?? "Could not save the settings.");
        return;
      }
      setPostHours(data.settings.scheduler.postHours.join(", "));
      setDailyLimit(String(data.settings.scheduler.dailyPostLimit));
      setMinGap(String(data.settings.scheduler.minGapMinutes));
      setClipSeconds(String(data.settings.defaults.clipSeconds));
      setPreset(data.settings.captions.preset);
      setFontSize(String(data.settings.captions.fontSize));
      setWordsPerLine(String(data.settings.captions.wordsPerLine));
      setHighlight(data.settings.captions.highlight);
      setPosition(data.settings.captions.position);
      setUppercase(data.settings.captions.uppercase);
      setMessage("Settings saved.");
      router.refresh();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    "w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-fg outline-none placeholder:text-subtle focus:border-line-strong";
  const labelClass = "mb-1.5 block text-xs font-medium text-fg-soft";

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-line bg-surface/50 p-4">
        <h2 className="text-sm font-semibold">Scheduler</h2>
        <p className="mt-1 text-xs text-muted">
          When enabled, approved plans are rendered automatically and published in the allowed hours.
        </p>

        <label className="mt-4 flex cursor-pointer items-center gap-2 text-sm text-fg-soft">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => setEnabled(event.target.checked)}
            className="accent-red-500"
          />
          Enable automatic rendering and publishing
        </label>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClass} htmlFor="settings-hours">
              Posting hours (0-23, comma separated)
            </label>
            <input
              id="settings-hours"
              type="text"
              value={postHours}
              onChange={(event) => setPostHours(event.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="settings-timezone">
              Time zone
            </label>
            <input
              id="settings-timezone"
              list="timezones"
              value={timezone}
              onChange={(event) => setTimezone(event.target.value)}
              className={inputClass}
            />
            <datalist id="timezones">
              {COMMON_TIMEZONES.map((zone) => (
                <option key={zone} value={zone} />
              ))}
            </datalist>
          </div>
          <div>
            <label className={labelClass} htmlFor="settings-limit">
              Daily post limit
            </label>
            <input
              id="settings-limit"
              type="number"
              min={1}
              max={50}
              value={dailyLimit}
              onChange={(event) => setDailyLimit(event.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="settings-gap">
              Minimum gap between posts (minutes)
            </label>
            <input
              id="settings-gap"
              type="number"
              min={0}
              max={1440}
              value={minGap}
              onChange={(event) => setMinGap(event.target.value)}
              className={inputClass}
            />
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-line bg-surface/50 p-4">
        <h2 className="text-sm font-semibold">Clip defaults</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <label className={labelClass} htmlFor="settings-privacy">
              Visibility
            </label>
            <select
              id="settings-privacy"
              value={privacy}
              onChange={(event) => setPrivacy(event.target.value as Privacy)}
              className={inputClass}
            >
              <option value="private">Private</option>
              <option value="unlisted">Unlisted</option>
              <option value="public">Public</option>
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="settings-seconds">
              Clip length (seconds)
            </label>
            <input
              id="settings-seconds"
              type="number"
              min={5}
              max={180}
              value={clipSeconds}
              onChange={(event) => setClipSeconds(event.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="settings-fit">
              Framing
            </label>
            <select
              id="settings-fit"
              value={fit}
              onChange={(event) => setFit(event.target.value as FitMode)}
              className={inputClass}
            >
              <option value="crop">Center crop</option>
              <option value="blur">Blur background</option>
            </select>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-line bg-surface/50 p-4">
        <h2 className="text-sm font-semibold">Caption style</h2>
        <p className="mt-1 text-xs text-muted">
          Look of the word-level captions burned into the clips. The word being spoken is
          highlighted.
        </p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClass} htmlFor="settings-caption-preset">
              Preset
            </label>
            <select
              id="settings-caption-preset"
              value={preset}
              onChange={(event) => {
                const next = event.target.value as CaptionPreset;
                const values = CAPTION_PRESETS[next];
                setPreset(next);
                setFontSize(String(values.fontSize));
                setWordsPerLine(String(values.wordsPerLine));
                setHighlight(values.highlight);
                setPosition(values.position);
                setUppercase(values.uppercase);
              }}
              className={inputClass}
            >
              {(Object.keys(CAPTION_PRESETS) as CaptionPreset[]).map((id) => (
                <option key={id} value={id}>
                  {CAPTION_PRESET_LABELS[id]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="settings-caption-position">
              Position
            </label>
            <select
              id="settings-caption-position"
              value={position}
              onChange={(event) => setPosition(event.target.value as CaptionPosition)}
              className={inputClass}
            >
              <option value="bottom">Bottom</option>
              <option value="middle">Middle</option>
              <option value="top">Top</option>
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="settings-caption-size">
              Font size (40-140)
            </label>
            <input
              id="settings-caption-size"
              type="number"
              min={40}
              max={140}
              value={fontSize}
              onChange={(event) => setFontSize(event.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="settings-caption-words">
              Words per line (1-6)
            </label>
            <input
              id="settings-caption-words"
              type="number"
              min={1}
              max={6}
              value={wordsPerLine}
              onChange={(event) => setWordsPerLine(event.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="settings-caption-color">
              Highlight colour
            </label>
            <div className="flex items-center gap-2">
              <input
                id="settings-caption-color"
                type="color"
                value={/^#[0-9a-fA-F]{6}$/.test(highlight) ? highlight : "#FFE500"}
                onChange={(event) => setHighlight(event.target.value.toUpperCase())}
                className="h-9 w-12 cursor-pointer rounded border border-line bg-surface p-1"
              />
              <input
                type="text"
                value={highlight}
                onChange={(event) => setHighlight(event.target.value)}
                maxLength={7}
                aria-label="Highlight colour hex"
                className={`${inputClass} font-mono`}
              />
            </div>
          </div>
          <div className="flex items-end">
            <label className="flex cursor-pointer items-center gap-2 pb-2 text-sm text-fg-soft">
              <input
                type="checkbox"
                checked={uppercase}
                onChange={(event) => setUppercase(event.target.checked)}
                className="accent-red-500"
              />
              Uppercase
            </label>
          </div>
        </div>

        <div
          className={`mt-4 flex h-40 items-end justify-center overflow-hidden rounded-lg bg-gradient-to-b from-zinc-700 to-zinc-900 p-4 ${
            position === "top" ? "items-start" : position === "middle" ? "items-center" : ""
          }`}
        >
          <p
            className={`text-center font-bold tracking-wide ${
              preset === "box" ? "bg-black/80 px-3 py-1" : "drop-shadow-[0_2px_2px_rgba(0,0,0,0.9)]"
            }`}
            style={{
              fontSize: `${Math.round(Number(fontSize) / 4.5) || 16}px`,
              color: "#FFFFFF",
              WebkitTextStroke: preset === "box" ? undefined : "1px #101010",
            }}
          >
            {PREVIEW_WORDS.map((word, index) => (
              <span key={word} style={index === 1 ? { color: highlight } : undefined}>
                {uppercase ? word.toUpperCase() : word}
                {index < PREVIEW_WORDS.length - 1 ? " " : ""}
              </span>
            ))}
          </p>
        </div>
      </section>

      <section className="rounded-xl border border-line bg-surface/50 p-4">
        <h2 className="text-sm font-semibold">Read-only channel (API key mode)</h2>
        <p className="mt-1 text-xs text-muted">
          With YOUTUBE_API_KEY set, this channel id (or @handle / URL) is used to list uploads and
          views without OAuth. Uploading always requires a connected account.
        </p>
        <div className="mt-3">
          <label className={labelClass} htmlFor="settings-channel">
            Channel id, @handle or URL
          </label>
          <input
            id="settings-channel"
            type="text"
            value={channelId}
            onChange={(event) => setChannelId(event.target.value)}
            placeholder="UC… or @mychannel"
            className={inputClass}
          />
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => void save()} disabled={saving} className={buttonStyles.primary}>
          <Save className="h-4 w-4" />
          {saving ? "Saving…" : "Save settings"}
        </button>
        {message ? <span className="text-xs text-ok-soft">{message}</span> : null}
        {error ? <span className="text-xs text-brand-soft">{error}</span> : null}
      </div>
    </div>
  );
}
