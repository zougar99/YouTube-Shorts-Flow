import { NextResponse, type NextRequest } from "next/server";
import { invalidateCache } from "@/lib/cache";
import { isValidTimeZone, parsePostHours } from "@/lib/schedule";
import { getSettings, updateSettings } from "@/lib/store";
import type { FitMode, Privacy, Settings } from "@/lib/types";

export const dynamic = "force-dynamic";

const PRIVACIES: Privacy[] = ["private", "unlisted", "public"];
const FITS: FitMode[] = ["crop", "blur"];

function intInRange(value: unknown, min: number, max: number, fallback: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

export async function GET() {
  return NextResponse.json({ settings: await getSettings() });
}

export async function PUT(request: NextRequest) {
  let body: Partial<Settings>;
  try {
    body = (await request.json()) as Partial<Settings>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const current = await getSettings();
  const errors: string[] = [];
  const patch: Partial<Settings> = {};

  if (body.scheduler) {
    const scheduler = { ...current.scheduler };
    const input = body.scheduler;

    if (typeof input.enabled === "boolean") scheduler.enabled = input.enabled;
    if (input.dailyPostLimit !== undefined) {
      scheduler.dailyPostLimit = intInRange(input.dailyPostLimit, 1, 50, current.scheduler.dailyPostLimit);
    }
    if (input.postHours !== undefined) {
      const hours = Array.isArray(input.postHours)
        ? input.postHours.map(Number)
        : parsePostHours(String(input.postHours));
      const valid = hours.filter((hour) => Number.isInteger(hour) && hour >= 0 && hour <= 23);
      if (valid.length === 0) {
        errors.push("At least one valid post hour (0-23) is required");
      } else {
        scheduler.postHours = [...new Set(valid)].sort((a, b) => a - b);
      }
    }
    if (input.timezone !== undefined) {
      if (!isValidTimeZone(input.timezone)) errors.push(`Unknown time zone "${input.timezone}"`);
      else scheduler.timezone = input.timezone;
    }
    if (input.minGapMinutes !== undefined) {
      scheduler.minGapMinutes = intInRange(input.minGapMinutes, 0, 1440, current.scheduler.minGapMinutes);
    }
    patch.scheduler = scheduler;
  }

  if (body.defaults) {
    const defaults = { ...current.defaults };
    const input = body.defaults;

    if (input.privacy !== undefined) {
      if (!PRIVACIES.includes(input.privacy)) errors.push("Invalid default privacy");
      else defaults.privacy = input.privacy;
    }
    if (input.fit !== undefined) {
      if (!FITS.includes(input.fit)) errors.push("Invalid default fit mode");
      else defaults.fit = input.fit;
    }
    if (input.clipSeconds !== undefined) {
      defaults.clipSeconds = intInRange(input.clipSeconds, 5, 180, current.defaults.clipSeconds);
    }
    patch.defaults = defaults;
  }

  if (typeof body.channelId === "string") {
    patch.channelId = body.channelId.trim();
  }

  if (errors.length > 0) {
    return NextResponse.json({ error: errors.join(" "), errors }, { status: 400 });
  }

  const settings = await updateSettings(patch);
  invalidateCache("yt:");
  return NextResponse.json({ settings });
}
