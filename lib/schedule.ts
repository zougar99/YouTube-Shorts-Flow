import { zonedParts } from "./format";

/**
 * Time-zone aware scheduling helpers. Pure functions only (no Node.js APIs) so
 * they can run on the server, in the browser and in tests.
 */

/** Offset (ms) between wall-clock time in `timeZone` and UTC at `date`. */
export function tzOffsetMs(date: Date, timeZone: string): number {
  const parts = zonedParts(date, timeZone);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** Converts a wall-clock time in `timeZone` to the matching UTC instant. */
export function zonedTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string,
): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute, 0);
  // Two passes handle DST transitions correctly.
  let ts = guess - tzOffsetMs(new Date(guess), timeZone);
  ts = guess - tzOffsetMs(new Date(ts), timeZone);
  return new Date(ts);
}

/** "YYYY-MM-DD" of `date` in `timeZone`. */
export function localDayKey(date: Date, timeZone: string): string {
  const { year, month, day } = zonedParts(date, timeZone);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** "9, 12, 18" -> [9, 12, 18] (sorted, de-duplicated, valid hours only). */
export function parsePostHours(input: string): number[] {
  const hours = input
    .split(/[\s,]+/)
    .filter((part) => part.trim() !== "")
    .map((part) => Number(part))
    .filter((hour) => Number.isInteger(hour) && hour >= 0 && hour <= 23);
  return [...new Set(hours)].sort((a, b) => a - b);
}

export function isWithinPostHours(date: Date, postHours: number[], timeZone: string): boolean {
  if (postHours.length === 0) return true;
  return postHours.includes(zonedParts(date, timeZone).hour);
}

/**
 * Next moment (>= `from`) whose local hour is one of `postHours`, skipping
 * slots that are closer than `minGapMinutes` to an already taken slot.
 */
export function nextPostSlot(
  from: Date,
  postHours: number[],
  timeZone: string,
  taken: Date[] = [],
  minGapMinutes = 0,
): Date | null {
  const hours = [...new Set(postHours)].sort((a, b) => a - b);
  if (hours.length === 0) return null;
  const start = zonedParts(from, timeZone);
  const gapMs = minGapMinutes * 60_000;

  for (let offset = 0; offset < 8; offset += 1) {
    const calendar = new Date(Date.UTC(start.year, start.month - 1, start.day + offset));
    const year = calendar.getUTCFullYear();
    const month = calendar.getUTCMonth() + 1;
    const day = calendar.getUTCDate();
    for (const hour of hours) {
      const candidate = zonedTimeToUtc(year, month, day, hour, 0, timeZone);
      if (candidate.getTime() < from.getTime()) continue;
      if (gapMs > 0 && taken.some((slot) => Math.abs(slot.getTime() - candidate.getTime()) < gapMs)) {
        continue;
      }
      return candidate;
    }
  }
  return null;
}

/**
 * True when `at` is closer than `minGapMinutes` to one of the `taken` moments
 * (other than `ignore`, e.g. the plan's own slot). Used by the scheduler to
 * space uploads apart.
 */
export function isTooClose(
  at: Date,
  taken: Date[],
  minGapMinutes: number,
  ignore?: Date,
): boolean {
  const gapMs = Math.max(0, minGapMinutes) * 60_000;
  if (gapMs === 0) return false;
  const value = at.getTime();
  const ignoreValue = ignore?.getTime();
  return taken.some((slot) => {
    const other = slot.getTime();
    return other !== ignoreValue && Math.abs(other - value) < gapMs;
  });
}

export function publishedCountForDay(
  plans: { published?: { publishedAt: string } | null }[],
  dayKey: string,
  timeZone: string,
): number {
  return plans.filter(
    (plan) => plan.published && localDayKey(new Date(plan.published.publishedAt), timeZone) === dayKey,
  ).length;
}

/** Monday-based start of the week containing `date`, in `timeZone` (as a day key). */
export function startOfWeekKey(date: Date, timeZone: string): string {
  const { year, month, day } = zonedParts(date, timeZone);
  const calendar = new Date(Date.UTC(year, month - 1, day));
  const weekday = (calendar.getUTCDay() + 6) % 7; // Monday = 0
  calendar.setUTCDate(calendar.getUTCDate() - weekday);
  return calendar.toISOString().slice(0, 10);
}

export function addDaysToKey(dayKey: string, days: number): string {
  const [year, month, day] = dayKey.split("-").map(Number);
  const calendar = new Date(Date.UTC(year, month - 1, day + days));
  return calendar.toISOString().slice(0, 10);
}
