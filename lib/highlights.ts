import type { Highlight, RetentionPoint } from "./types";

/**
 * Finds the moments of a video that hold attention best, from the audience
 * retention curve. Pure functions: no I/O, so they are easy to test.
 */

export interface HighlightOptions {
  /** Length of the suggested clips in seconds (10-180, default 45). */
  lengthSec?: number;
  /** Number of suggestions (1-10, default 3). */
  count?: number;
}

function average(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/**
 * Best non-overlapping windows of the retention curve.
 *
 * Windows are ranked by `average watch ratio × average relative performance`
 * (how the video does against similar videos at the same position), so a
 * moment has to hold viewers *and* beat the norm to come first. The first 5%
 * of a long video is skipped: everybody starts there, so its retention says
 * nothing about the moment itself.
 */
export function findHighlights(
  points: RetentionPoint[],
  durationSec: number,
  options: HighlightOptions = {},
): Highlight[] {
  const sorted = [...points].sort((a, b) => a.ratio - b.ratio);
  const duration = Math.max(1, durationSec);
  const length = Math.min(Math.max(options.lengthSec ?? 45, 10), Math.min(180, duration));
  const count = Math.min(Math.max(options.count ?? 3, 1), 10);
  if (sorted.length < 2) return [];

  const overall = average(sorted.map((point) => point.watchRatio));
  const step = duration / Math.max(1, sorted.length - 1);
  const windowPoints = Math.max(1, Math.round(length / step));
  const skipIntro = duration >= length * 3 ? 0.05 * duration : 0;

  const candidates: (Highlight & { rank: number })[] = [];
  for (let start = 0; start + windowPoints - 1 < sorted.length; start += 1) {
    const slice = sorted.slice(start, start + windowPoints);
    const startSec = slice[0].ratio * duration;
    const endSec = Math.min(duration, startSec + length);
    if (startSec < skipIntro || startSec > duration * 0.98) continue;
    const score = average(slice.map((point) => point.watchRatio));
    const relative = average(slice.map((point) => (point.relative > 0 ? point.relative : 1)));
    candidates.push({ startSec, endSec, score, lift: score - overall, rank: score * relative });
  }
  if (candidates.length === 0) return [];

  const chosen: Highlight[] = [];
  const ranked = [...candidates].sort((a, b) => b.rank - a.rank);
  for (const candidate of ranked) {
    if (chosen.length >= count) break;
    const overlaps = chosen.some(
      (existing) =>
        candidate.startSec < existing.endSec && existing.startSec < candidate.endSec,
    );
    if (!overlaps) {
      const { rank: _rank, ...highlight } = candidate;
      void _rank;
      chosen.push(highlight);
    }
  }
  return chosen.sort((a, b) => a.startSec - b.startSec);
}

/** Deterministic sample curve used in demo mode. */
export function demoRetention(videoId: string, durationSec = 600): RetentionPoint[] {
  let seed = 0;
  for (const char of videoId) seed = (seed * 31 + char.charCodeAt(0)) % 100_003;
  const points: RetentionPoint[] = [];
  const count = 100;
  for (let index = 0; index < count; index += 1) {
    const ratio = index / (count - 1);
    const decay = 1 - 0.55 * Math.pow(ratio, 0.7);
    const bump = 0.08 * Math.sin(ratio * 22 + seed / 700);
    const drop = ratio > 0.86 ? -0.12 : 0;
    const watchRatio = Math.min(1, Math.max(0.05, decay + bump + drop));
    points.push({
      ratio,
      watchRatio: Math.round(watchRatio * 1000) / 1000,
      relative: Math.round((0.9 + 0.25 * Math.sin(ratio * 9 + seed / 300)) * 1000) / 1000,
    });
  }
  void durationSec;
  return points;
}
