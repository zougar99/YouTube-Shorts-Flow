import type { PlanStatus, SourceType } from "./types";

/** Minimal shape of a plan needed to detect overlapping clips. */
export interface ExistingClip {
  id: string;
  source: { type: SourceType; videoId?: string; path?: string };
  clip: { startSec: number; endSec: number; title: string };
  status: PlanStatus;
}

export interface ClipOverlap {
  id: string;
  title: string;
  status: PlanStatus;
  startSec: number;
  endSec: number;
  /** Seconds shared with the range being checked. */
  overlapSec: number;
}

export interface OverlapSource {
  type: SourceType;
  videoId?: string;
  path?: string;
}

/** True when both refer to the same source video (or the same local file). */
export function sameSource(a: OverlapSource, b: OverlapSource): boolean {
  if (a.type !== b.type) return false;
  if (a.type === "youtube") {
    return Boolean(a.videoId) && a.videoId === b.videoId;
  }
  const left = (a.path ?? "").trim();
  return left.length > 0 && left === (b.path ?? "").trim();
}

/**
 * Existing clips whose range overlaps [startSec, endSec] on the same source.
 * Touching ranges (less than `toleranceSec` in common) are not reported.
 */
export function findOverlaps(
  source: OverlapSource,
  startSec: number,
  endSec: number,
  plans: ExistingClip[],
  options: { excludeId?: string; toleranceSec?: number } = {},
): ClipOverlap[] {
  const tolerance = options.toleranceSec ?? 0.5;
  if (!(endSec > startSec)) return [];
  const overlaps: ClipOverlap[] = [];
  for (const plan of plans) {
    if (options.excludeId && plan.id === options.excludeId) continue;
    if (!sameSource(source, plan.source)) continue;
    const overlapSec = Math.min(endSec, plan.clip.endSec) - Math.max(startSec, plan.clip.startSec);
    if (overlapSec > tolerance) {
      overlaps.push({
        id: plan.id,
        title: plan.clip.title,
        status: plan.status,
        startSec: plan.clip.startSec,
        endSec: plan.clip.endSec,
        overlapSec,
      });
    }
  }
  return overlaps.sort((a, b) => b.overlapSec - a.overlapSec || a.startSec - b.startSec);
}
