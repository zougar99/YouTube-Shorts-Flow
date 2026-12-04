import { env } from "./env";
import { isRunning, preparePlan, publishPlan } from "./pipeline";
import { isTooClose, isWithinPostHours, localDayKey, publishedCountForDay } from "./schedule";
import { getPlan, getSettings, listPlans } from "./store";
import type { ClipPlan } from "./types";

/**
 * In-process scheduler. Every minute it
 *   1. renders every approved plan (download + cut), and
 *   2. publishes rendered plans whose scheduled time has come, respecting the
 *      daily limit and the allowed posting hours.
 *
 * It is started from instrumentation.ts when the server boots. A single tick
 * can also be triggered manually through POST /api/scheduler/run.
 */

export interface TickResult {
  skipped?: string;
  prepared: string[];
  published: string[];
  deferred: { id: string; reason: string }[];
}

interface SchedulerState {
  timer?: ReturnType<typeof setInterval>;
  intervalMs: number;
  running: boolean;
  lastTickAt?: string;
  lastError?: string;
  lastResult?: TickResult;
}

const globalForScheduler = globalThis as typeof globalThis & {
  __sfScheduler?: SchedulerState;
};

const state = (globalForScheduler.__sfScheduler ??= { running: false, intervalMs: 60_000 });

export function startScheduler(intervalMs = 60_000): void {
  state.intervalMs = intervalMs;
  if (state.timer) return;
  state.timer = setInterval(() => {
    void tick().catch((error: unknown) => {
      state.lastError = error instanceof Error ? error.message : String(error);
    });
  }, intervalMs);
  state.timer.unref?.();

  const kickoff = setTimeout(() => {
    void tick().catch(() => undefined);
  }, 5_000);
  kickoff.unref?.();
}

export function schedulerStatus(): {
  running: boolean;
  intervalMs: number;
  lastTickAt?: string;
  lastError?: string;
} {
  return {
    running: state.running,
    intervalMs: state.intervalMs,
    lastTickAt: state.lastTickAt,
    lastError: state.lastError,
  };
}

function bySchedule(a: ClipPlan, b: ClipPlan): number {
  const left = a.scheduledAt ?? a.createdAt;
  const right = b.scheduledAt ?? b.createdAt;
  return left.localeCompare(right);
}

export async function tick(): Promise<TickResult> {
  const result: TickResult = { prepared: [], published: [], deferred: [] };
  if (state.running) {
    return { ...result, skipped: "already-running" };
  }

  state.running = true;
  try {
    const settings = await getSettings();
    if (!env.enableAutoPublish) {
      return { ...result, skipped: "auto-publish-disabled" };
    }
    if (!settings.scheduler.enabled) {
      return { ...result, skipped: "scheduler-disabled" };
    }

    const { timezone, dailyPostLimit, postHours, minGapMinutes } = settings.scheduler;

    // 1) Render approved plans.
    const initial = await listPlans();
    const toPrepare = initial
      .filter((plan) => plan.status === "approved" && !plan.demo)
      .sort(bySchedule);
    for (const plan of toPrepare) {
      if (isRunning(plan.id)) continue;
      await preparePlan(plan.id);
      result.prepared.push(plan.id);
    }

    // 2) Publish what is due.
    const now = new Date();
    const plans = await listPlans();
    const today = localDayKey(now, timezone);
    let postedToday = publishedCountForDay(plans, today, timezone);
    // Moments already taken today by published Shorts or by other plans that
    // are still waiting: a new upload must not land closer than the gap.
    const lastPost = (plan: ClipPlan): Date | null => {
      const stamp = plan.published?.publishedAt ?? plan.scheduledAt;
      return stamp ? new Date(stamp) : null;
    };
    const taken = plans
      .filter(
        (plan) =>
          plan.status !== "failed" &&
          !plan.demo &&
          (plan.published
            ? localDayKey(new Date(plan.published.publishedAt), timezone) === today
            : plan.status === "ready" && plan.scheduledAt !== null),
      )
      .map(lastPost)
      .filter((value): value is Date => value !== null);

    const due = plans
      .filter(
        (plan) =>
          plan.status === "ready" &&
          !plan.demo &&
          plan.scheduledAt !== null &&
          new Date(plan.scheduledAt).getTime() <= now.getTime(),
      )
      .sort(bySchedule);

    for (const plan of due) {
      if (postedToday >= dailyPostLimit) {
        result.deferred.push({ id: plan.id, reason: "daily-limit" });
        continue;
      }
      if (!isWithinPostHours(now, postHours, timezone)) {
        result.deferred.push({ id: plan.id, reason: "outside-post-hours" });
        continue;
      }
      if (isRunning(plan.id)) continue;
      const scheduledAt = new Date(plan.scheduledAt as string);
      if (isTooClose(now, taken, minGapMinutes, scheduledAt)) {
        result.deferred.push({ id: plan.id, reason: "min-gap" });
        continue;
      }
      await publishPlan(plan.id);
      const updated = await getPlan(plan.id);
      if (updated?.published) {
        postedToday += 1;
        taken.push(new Date(updated.published.publishedAt));
        result.published.push(plan.id);
      } else {
        result.deferred.push({ id: plan.id, reason: "publish-failed" });
      }
    }

    state.lastTickAt = now.toISOString();
    state.lastError = undefined;
    state.lastResult = result;
    return result;
  } catch (error) {
    state.lastError = error instanceof Error ? error.message : String(error);
    throw error;
  } finally {
    state.running = false;
  }
}
