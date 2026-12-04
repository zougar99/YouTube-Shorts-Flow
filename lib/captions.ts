/**
 * Word-level captions.
 *
 * Two sources of timing:
 *   1. the captions of the source video (YouTube json3, word-timed), or
 *   2. a script typed by the user, aligned on the speech segments found by
 *      ffmpeg's silencedetect filter.
 *
 * The result is an ASS (Advanced SubStation Alpha) file rendered by libass:
 * short chunks of words, the word being spoken highlighted.
 *
 * This module has no Node.js or ffmpeg dependency so it can be unit-tested
 * and used from the browser.
 */

import type { CaptionPosition, CaptionPreset, CaptionSettings } from "./types";


export interface SpeechSegment {
  start: number;
  end: number;
}

export interface WordTiming {
  word: string;
  start: number;
  end: number;
}

export interface AssOptions {
  fontFamily?: string;
  width?: number;
  height?: number;
  fontSize?: number;
  /** Words shown at the same time. */
  chunkWords?: number;
  /** Vertical margin from the bottom (pixels at 1080x1920). */
  marginV?: number;
  /** Colour of the word being spoken ("#RRGGBB"). */
  highlightColor?: string;
  outline?: number;
  shadow?: number;
  /** Opaque box behind the text instead of an outline. */
  boxed?: boolean;
  uppercase?: boolean;
}

const DEFAULT_ASS: Required<AssOptions> = {
  fontFamily: "Arial",
  width: 1080,
  height: 1920,
  fontSize: 86,
  chunkWords: 3,
  marginV: 400,
  highlightColor: "#FFE500",
  outline: 7,
  shadow: 2,
  boxed: false,
  uppercase: false,
};

/* -------------------------------------------------------------------------- */
/* Styles                                                                     */
/* -------------------------------------------------------------------------- */

export type { CaptionPosition, CaptionPreset, CaptionSettings } from "./types";

export const CAPTION_PRESETS: Record<CaptionPreset, Omit<CaptionSettings, "preset">> = {
  classic: { fontSize: 86, wordsPerLine: 3, highlight: "#FFE500", position: "bottom", uppercase: false },
  bold: { fontSize: 104, wordsPerLine: 2, highlight: "#00E5FF", position: "middle", uppercase: true },
  box: { fontSize: 80, wordsPerLine: 3, highlight: "#FFE500", position: "bottom", uppercase: false },
  minimal: { fontSize: 64, wordsPerLine: 4, highlight: "#FF4D4D", position: "bottom", uppercase: false },
};

export const CAPTION_PRESET_LABELS: Record<CaptionPreset, string> = {
  classic: "Classic: yellow word, outlined",
  bold: "Bold: big, uppercase, cyan word",
  box: "Box: text on a dark box",
  minimal: "Minimal: small text, red word",
};

export const DEFAULT_CAPTION_SETTINGS: CaptionSettings = {
  preset: "classic",
  ...CAPTION_PRESETS.classic,
};

const PRESET_IDS = Object.keys(CAPTION_PRESETS) as CaptionPreset[];
const POSITIONS: CaptionPosition[] = ["bottom", "middle", "top"];

/** Clamps and sanitizes stored or user-provided caption settings. */
export function resolveCaptionSettings(
  input?: Partial<CaptionSettings> | null,
): CaptionSettings {
  const source = input ?? {};
  const preset = PRESET_IDS.includes(source.preset as CaptionPreset)
    ? (source.preset as CaptionPreset)
    : DEFAULT_CAPTION_SETTINGS.preset;
  const base = CAPTION_PRESETS[preset];
  const clampInt = (value: unknown, min: number, max: number, fallback: number) => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.min(max, Math.max(min, Math.round(parsed)));
  };
  const highlight =
    typeof source.highlight === "string" && /^#[0-9a-fA-F]{6}$/.test(source.highlight)
      ? source.highlight.toUpperCase()
      : base.highlight;
  return {
    preset,
    fontSize: clampInt(source.fontSize, 40, 140, base.fontSize),
    wordsPerLine: clampInt(source.wordsPerLine, 1, 6, base.wordsPerLine),
    highlight,
    position: POSITIONS.includes(source.position as CaptionPosition)
      ? (source.position as CaptionPosition)
      : base.position,
    uppercase: typeof source.uppercase === "boolean" ? source.uppercase : base.uppercase,
  };
}

const POSITION_MARGIN: Record<CaptionPosition, number> = { bottom: 400, middle: 800, top: 1480 };

/** ASS colour ("&HAABBGGRR") from a "#RRGGBB" string. */
export function assColor(hex: string, alpha = 0): string {
  const match = /^#?([0-9a-fA-F]{6})$/.exec(hex);
  const value = match ? match[1] : "FFE500";
  const red = value.slice(0, 2);
  const green = value.slice(2, 4);
  const blue = value.slice(4, 6);
  const opacity = Math.min(255, Math.max(0, Math.round(alpha)))
    .toString(16)
    .padStart(2, "0")
    .toUpperCase();
  return `&H${opacity}${blue}${green}${red}`.toUpperCase();
}

/** libass options for a style: position, size, colours, box and case. */
export function captionAssOptions(style: CaptionSettings, fontFamily: string): AssOptions {
  return {
    fontFamily,
    fontSize: style.fontSize,
    chunkWords: style.wordsPerLine,
    marginV: POSITION_MARGIN[style.position],
    highlightColor: style.highlight,
    boxed: style.preset === "box",
    outline: style.preset === "minimal" ? 4 : style.preset === "bold" ? 10 : 7,
    shadow: style.preset === "minimal" ? 0 : 2,
    uppercase: style.uppercase,
  };
}

/** Splits a script into words (line breaks are just spaces). */
export function splitWords(script: string): string[] {
  return script
    .replace(/[\r\n]+/g, " ")
    .split(/\s+/)
    .map((word) => word.trim())
    .filter(Boolean);
}

/**
 * Turns the stderr of `ffmpeg -af silencedetect` into speech segments within
 * [0, duration]. Without any detected silence the whole clip is one segment.
 */
export function parseSilences(stderr: string, duration: number): SpeechSegment[] {
  const starts: number[] = [];
  const ends: number[] = [];
  for (const line of stderr.split(/\r?\n/)) {
    const start = /silence_start:\s*(-?[\d.]+)/.exec(line);
    if (start) starts.push(Math.max(0, Number(start[1])));
    const end = /silence_end:\s*(-?[\d.]+)/.exec(line);
    if (end) ends.push(Number(end[1]));
  }

  const segments: SpeechSegment[] = [];
  let cursor = 0;
  for (let index = 0; index < starts.length; index += 1) {
    const silenceStart = Math.min(starts[index], duration);
    if (silenceStart - cursor >= 0.08) segments.push({ start: cursor, end: silenceStart });
    const silenceEnd = ends[index];
    if (silenceEnd === undefined) {
      // The clip ends in a silence that never closes.
      cursor = duration;
      break;
    }
    cursor = Math.max(cursor, Math.min(silenceEnd, duration));
  }
  if (duration - cursor >= 0.08) segments.push({ start: cursor, end: duration });
  return segments.length > 0 ? segments : [{ start: 0, end: Math.max(0.1, duration) }];
}

/** Total speech time of a list of segments. */
export function speechDuration(segments: SpeechSegment[]): number {
  return segments.reduce((total, segment) => total + Math.max(0, segment.end - segment.start), 0);
}

/**
 * Time at which a fraction (0-1) of the total speech time is reached. A
 * fraction that lands exactly on the end of a segment moves to the start of
 * the next one, so nothing is placed inside a pause.
 */
export function timeAtSpeechFraction(segments: SpeechSegment[], fraction: number): number {
  const total = speechDuration(segments);
  if (total <= 0) return segments[0]?.start ?? 0;
  let remaining = Math.min(1, Math.max(0, fraction)) * total;
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    const length = Math.max(0, segment.end - segment.start);
    if (remaining < length || index === segments.length - 1) {
      return Math.min(segment.start + remaining, segment.end);
    }
    remaining -= length;
  }
  return segments[segments.length - 1]?.end ?? 0;
}

/** End of the speech segment containing `time` (or `time` when outside). */
export function segmentEndAt(segments: SpeechSegment[], time: number): number {
  for (const segment of segments) {
    if (time >= segment.start && time < segment.end) return segment.end;
  }
  return time;
}

/**
 * Spreads the words of a script over the speech segments, proportionally to
 * their length (longer words are given more time). A word never stays on
 * screen during a pause: it ends with its speech segment.
 */
export function alignWords(
  words: string[],
  segments: SpeechSegment[],
  duration: number,
): WordTiming[] {
  if (words.length === 0) return [];
  const usable = segments.filter((segment) => segment.end > segment.start);
  const bounds = usable.length > 0 ? usable : [{ start: 0, end: Math.max(0.1, duration) }];
  const weights = words.map((word) => word.length + 2);
  const total = weights.reduce((sum, weight) => sum + weight, 0);

  const timings: WordTiming[] = [];
  let cumulative = 0;
  for (let index = 0; index < words.length; index += 1) {
    const start = timeAtSpeechFraction(bounds, cumulative / total);
    cumulative += weights[index];
    const end = Math.min(
      timeAtSpeechFraction(bounds, cumulative / total),
      segmentEndAt(bounds, start),
    );
    timings.push({
      word: words[index],
      start,
      end: Math.max(start + 0.04, end),
    });
  }
  // Never overlap: a word ends where the next one starts.
  for (let index = 0; index < timings.length - 1; index += 1) {
    timings[index].end = Math.min(timings[index].end, timings[index + 1].start);
    if (timings[index].end <= timings[index].start) {
      timings[index].end = timings[index].start + 0.04;
    }
  }
  return timings;
}

interface Json3Event {
  tStartMs?: number;
  dDurationMs?: number;
  segs?: { utf8?: string; tOffsetMs?: number }[];
}

/**
 * Word timings from a YouTube json3 caption file. Times are in seconds from
 * the start of the source video. Rolling cues (auto-captions) are supported:
 * each segment carries its own offset.
 */
export function parseJson3Captions(json: string): WordTiming[] {
  let data: { events?: Json3Event[] };
  try {
    data = JSON.parse(json) as { events?: Json3Event[] };
  } catch {
    return [];
  }
  const words: WordTiming[] = [];
  for (const event of data.events ?? []) {
    const eventStart = Number(event.tStartMs ?? 0) / 1000;
    const eventEnd = eventStart + Number(event.dDurationMs ?? 0) / 1000;
    const segments = (event.segs ?? []).filter((segment) => (segment.utf8 ?? "").trim() !== "");
    if (segments.length === 0) continue;

    const starts = segments.map(
      (segment) => eventStart + Number(segment.tOffsetMs ?? 0) / 1000,
    );
    segments.forEach((segment, index) => {
      const text = (segment.utf8 ?? "").replace(/\s+/g, " ").trim();
      const start = starts[index];
      const next = starts[index + 1];
      const end = next !== undefined ? Math.min(next, eventEnd) : eventEnd;
      // A segment can hold several words: split it and share its time span.
      const parts = splitWords(text);
      if (parts.length === 0) return;
      const span = Math.max(0.04, end - start);
      const weights = parts.map((part) => part.length + 1);
      const total = weights.reduce((sum, weight) => sum + weight, 0);
      let offset = 0;
      parts.forEach((part, partIndex) => {
        const partStart = start + (span * offset) / total;
        offset += weights[partIndex];
        const partEnd = start + (span * offset) / total;
        words.push({ word: part, start: partStart, end: Math.max(partStart + 0.04, partEnd) });
      });
    });
  }
  words.sort((a, b) => a.start - b.start);
  return words;
}

/** Keeps the words spoken inside [startSec, endSec] and rebases them to 0. */
export function clipWords(
  words: WordTiming[],
  startSec: number,
  endSec: number,
): WordTiming[] {
  const length = endSec - startSec;
  const result: WordTiming[] = [];
  for (const word of words) {
    if (word.end <= startSec || word.start >= endSec) continue;
    const start = Math.max(0, word.start - startSec);
    const end = Math.min(length, word.end - startSec);
    if (end - start < 0.02) continue;
    result.push({ word: word.word, start, end });
  }
  return result;
}

/** Groups words into chunks of a few words, without splitting long chunks. */
export function chunkWords(words: WordTiming[], maxWords = 3, maxChars = 20): WordTiming[][] {
  const chunks: WordTiming[][] = [];
  let current: WordTiming[] = [];
  let length = 0;
  for (const word of words) {
    const candidate = current.length === 0 ? word.word.length : length + 1 + word.word.length;
    if (current.length >= maxWords || (current.length > 0 && candidate > maxChars)) {
      chunks.push(current);
      current = [];
      length = 0;
    }
    length = current.length === 0 ? word.word.length : length + 1 + word.word.length;
    current.push(word);
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

function assTime(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const centis = Math.round(clamped * 100);
  const hours = Math.floor(centis / 360_000);
  const minutes = Math.floor((centis % 360_000) / 6000);
  const secs = Math.floor((centis % 6000) / 100);
  const rest = centis % 100;
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${hours}:${pad(minutes)}:${pad(secs)}.${pad(rest)}`;
}

function escapeAss(text: string): string {
  return text.replace(/[\\{}]/g, "").replace(/[<>]/g, "");
}

const WHITE = "{\\c&H00FFFFFF&}";

/**
 * Builds the ASS script: each event shows a chunk of words with the word
 * currently spoken highlighted.
 */
export function buildAss(words: WordTiming[], options: AssOptions = {}): string {
  const config = { ...DEFAULT_ASS, ...options };
  const header = [
    "[Script Info]",
    "ScriptType: v4.00+",
    `PlayResX: ${config.width}`,
    `PlayResY: ${config.height}`,
    "WrapStyle: 2",
    "ScaledBorderAndShadow: yes",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: Cap,${config.fontFamily},${config.fontSize},&H00FFFFFF,${assColor(config.highlightColor)},&H00101010,&H80000000,-1,0,0,0,100,100,1,0,${config.boxed ? 3 : 1},${config.boxed ? 16 : config.outline},${config.boxed ? 0 : config.shadow},2,60,60,${config.marginV},1`,
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  ];

  const events: string[] = [];
  const highlight = `{\\c${assColor(config.highlightColor)}&}`;
  const chunks = chunkWords(words, config.chunkWords);
  chunks.forEach((chunk, chunkIndex) => {
    const nextChunkStart = chunks[chunkIndex + 1]?.[0]?.start;
    chunk.forEach((word, index) => {
      const isLast = index === chunk.length - 1;
      let end = isLast ? word.end + 0.25 : chunk[index + 1].start;
      if (isLast && nextChunkStart !== undefined) end = Math.min(end, nextChunkStart);
      if (end <= word.start) end = word.start + 0.05;
      const text = chunk
        .map((candidate, candidateIndex) => {
          const color = candidateIndex === index ? highlight : WHITE;
          const text = config.uppercase ? candidate.word.toUpperCase() : candidate.word;
          return `${color}${escapeAss(text)}`;
        })
        .join(" ");
      events.push(
        `Dialogue: 0,${assTime(word.start)},${assTime(end)},Cap,,0,0,0,,${text}`,
      );
    });
  });

  return [...header, ...events, ""].join("\n");
}

/** Family name of a font file, for libass. */
export function fontFamilyFromPath(fontPath: string): string {
  const file = fontPath.split(/[\\/]/).pop()?.toLowerCase() ?? "";
  const table: [RegExp, string][] = [
    [/dejavusans/, "DejaVu Sans"],
    [/dejavuserif/, "DejaVu Serif"],
    [/liberationsans/, "Liberation Sans"],
    [/liberationserif/, "Liberation Serif"],
    [/notosans/, "Noto Sans"],
    [/notoarabic/, "Noto Sans Arabic"],
    [/segoeui/, "Segoe UI"],
    [/arial/, "Arial"],
    [/helvetica/, "Helvetica"],
    [/roboto/, "Roboto"],
    [/inter/, "Inter"],
    [/montserrat/, "Montserrat"],
  ];
  for (const [pattern, family] of table) {
    if (pattern.test(file)) return family;
  }
  return "Arial";
}
