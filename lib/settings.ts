import { CAPTION_PRESETS, resolveCaptionSettings } from "./captions";
import { isValidTimeZone, parsePostHours } from "./schedule";
import type {
  CaptionPosition,
  CaptionPreset,
  FitMode,
  Privacy,
  Settings,
} from "./types";

const PRIVACIES: Privacy[] = ["private", "unlisted", "public"];
const FITS: FitMode[] = ["crop", "blur"];
const PRESETS: CaptionPreset[] = ["classic", "bold", "box", "minimal"];
const POSITIONS: CaptionPosition[] = ["bottom", "middle", "top"];

export interface SettingsPatchResult {
  patch: Partial<Settings>;
  errors: string[];
}

function intInRange(value: unknown, min: number, max: number, fallback: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

/**
 * Validates a settings payload against the current settings. Unknown fields
 * are ignored; invalid ones are reported and left unchanged.
 */
export function settingsPatch(
  current: Settings,
  body: Partial<Settings> | null | undefined,
): SettingsPatchResult {
  const errors: string[] = [];
  const patch: Partial<Settings> = {};
  if (!body || typeof body !== "object") return { patch, errors };

  if (body.scheduler) {
    const scheduler = { ...current.scheduler };
    const input = body.scheduler;

    if (typeof input.enabled === "boolean") scheduler.enabled = input.enabled;
    if (input.dailyPostLimit !== undefined) {
      scheduler.dailyPostLimit = intInRange(
        input.dailyPostLimit,
        1,
        50,
        current.scheduler.dailyPostLimit,
      );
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
      scheduler.minGapMinutes = intInRange(
        input.minGapMinutes,
        0,
        1440,
        current.scheduler.minGapMinutes,
      );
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

  if (body.captions) {
    const input = body.captions;
    // Changing the preset loads its values; explicit fields override them.
    const merged =
      input.preset !== undefined &&
      PRESETS.includes(input.preset) &&
      input.preset !== current.captions.preset
        ? { preset: input.preset, ...CAPTION_PRESETS[input.preset] }
        : { ...current.captions };
    if (input.preset !== undefined) {
      if (!PRESETS.includes(input.preset)) errors.push("Invalid caption preset");
      else merged.preset = input.preset;
    }
    if (input.fontSize !== undefined) {
      const size = Number(input.fontSize);
      if (!Number.isFinite(size) || size < 40 || size > 140) {
        errors.push("The caption font size must be between 40 and 140");
      } else merged.fontSize = Math.round(size);
    }
    if (input.wordsPerLine !== undefined) {
      const words = Number(input.wordsPerLine);
      if (!Number.isFinite(words) || words < 1 || words > 6) {
        errors.push("Words per line must be between 1 and 6");
      } else merged.wordsPerLine = Math.round(words);
    }
    if (input.highlight !== undefined) {
      if (typeof input.highlight !== "string" || !/^#[0-9a-fA-F]{6}$/.test(input.highlight)) {
        errors.push('The highlight colour must look like "#FFE500"');
      } else merged.highlight = input.highlight.toUpperCase();
    }
    if (input.position !== undefined) {
      if (!POSITIONS.includes(input.position)) errors.push("Invalid caption position");
      else merged.position = input.position;
    }
    if (typeof input.uppercase === "boolean") merged.uppercase = input.uppercase;
    patch.captions = resolveCaptionSettings(merged);
  }

  if (typeof body.channelId === "string") {
    patch.channelId = body.channelId.trim();
  }

  return { patch, errors };
}
