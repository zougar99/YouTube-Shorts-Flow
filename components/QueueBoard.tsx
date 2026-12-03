"use client";

import {
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Pencil,
  Play,
  RefreshCw,
  Send,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  formatBytes,
  formatDateTime,
  formatDuration,
  toLocalInputValue,
} from "@/lib/format";
import { zonedTimeToUtc } from "@/lib/schedule";
import { ACTIVE_STATUSES, type ClipPlan } from "@/lib/types";
import { buttonStyles, EmptyState, StatusBadge } from "./ui";

type TabKey = "all" | "draft" | "approved" | "ready" | "scheduled" | "published" | "failed";

const TABS: { key: TabKey; label: string }[] = [
  { key: "all", label: "All" },
  { key: "draft", label: "Drafts" },
  { key: "approved", label: "Approved" },
  { key: "ready", label: "Ready" },
  { key: "scheduled", label: "Scheduled" },
  { key: "published", label: "Published" },
  { key: "failed", label: "Failed" },
];

function matchesTab(plan: ClipPlan, tab: TabKey): boolean {
  if (tab === "all") return true;
  if (tab === "scheduled") {
    return Boolean(plan.scheduledAt) && ["approved", "ready"].includes(plan.status);
  }
  return plan.status === tab;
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

export function QueueBoard({
  initialPlans,
  timeZone,
}: {
  initialPlans: ClipPlan[];
  timeZone: string;
}) {
  const router = useRouter();
  const [plans, setPlans] = useState<ClipPlan[]>(initialPlans);
  const [tab, setTab] = useState<TabKey>("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [schedulingId, setSchedulingId] = useState<string | null>(null);
  const [scheduleValue, setScheduleValue] = useState("");

  // `initialPlans` seeds the list on mount; afterwards the board keeps itself
  // up to date by polling /api/plans (faster while a job is running).
  const hasRunning = useMemo(
    () => plans.some((plan) => ACTIVE_STATUSES.includes(plan.status)),
    [plans],
  );

  // After starting a job, poll quickly for a while so the transition to
  // "downloading" / "cutting" / "publishing" shows up right away.
  const [fast, setFast] = useState(false);
  const fastPolling = hasRunning || fast;

  useEffect(() => {
    if (!fast) return;
    const timeout = setTimeout(() => setFast(false), 20_000);
    return () => clearTimeout(timeout);
  }, [fast]);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/plans");
      if (!response.ok) return;
      const data = (await response.json()) as { plans: ClipPlan[] };
      setPlans(data.plans);
    } catch {
      // Keep the current list.
    }
  }, []);

  useEffect(() => {
    const interval = setInterval(
      () => {
        if (document.hidden) return;
        void refresh();
      },
      fastPolling ? 2_000 : 15_000,
    );
    return () => clearInterval(interval);
  }, [fastPolling, refresh]);

  const call = async (id: string, url: string, init: RequestInit, successMessage?: string) => {
    setBusyId(id);
    setMessage(null);
    if (url.endsWith("/run")) setFast(true);
    try {
      const response = await fetch(url, init);
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setMessage(data.error ?? "The request failed.");
      } else if (successMessage) {
        setMessage(successMessage);
      }
      await refresh();
      router.refresh();
    } catch {
      setMessage("Could not reach the server.");
    } finally {
      setBusyId(null);
    }
  };

  const json = (body: unknown): RequestInit => ({
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const approveAllDrafts = async () => {
    const drafts = plans.filter((plan) => plan.status === "draft");
    for (const plan of drafts) {
      await call(
        plan.id,
        `/api/plans/${plan.id}`,
        { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "approve" }) },
      );
    }
    setMessage(`${drafts.length} plan(s) approved.`);
  };

  const visible = plans.filter((plan) => matchesTab(plan, tab));
  const counts = Object.fromEntries(
    TABS.map((item) => [item.key, plans.filter((plan) => matchesTab(plan, item.key)).length]),
  ) as Record<TabKey, number>;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-lg border border-zinc-800 bg-zinc-900 p-1">
          {TABS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                tab === item.key ? "bg-zinc-800 text-zinc-100" : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {item.label}
              <span className="ml-1.5 text-[11px] text-zinc-500">{counts[item.key]}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {counts.draft > 1 ? (
            <button type="button" onClick={() => void approveAllDrafts()} className={buttonStyles.secondary}>
              <Check className="h-4 w-4" />
              Approve all drafts
            </button>
          ) : null}
          <button type="button" onClick={() => void refresh()} className={buttonStyles.ghost}>
            <RefreshCw className={`h-4 w-4 ${hasRunning ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {message ? (
        <p className="mb-4 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-300">
          {message}
        </p>
      ) : null}

      {visible.length === 0 ? (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/50">
          <EmptyState
            title="No plans here"
            description="Create a clip in the Studio to get started."
            action={
              <Link href="/studio" className={buttonStyles.primary}>
                New clip
              </Link>
            }
          />
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((plan) => {
            const running = ACTIVE_STATUSES.includes(plan.status);
            const busy = busyId === plan.id;
            const expanded = expandedId === plan.id;
            const length = plan.clip.endSec - plan.clip.startSec;
            const posterUrl = plan.output?.poster
              ? `/api/plans/${plan.id}/media?type=poster`
              : plan.source.thumbnail;

            return (
              <article
                key={plan.id}
                className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/50"
              >
                <div className="flex gap-4 p-4">
                  <div className="relative h-28 w-16 shrink-0 overflow-hidden rounded-lg bg-zinc-800">
                    {posterUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={posterUrl} alt="" className="h-full w-full object-cover" />
                    ) : null}
                    <span className="absolute bottom-1 left-1 rounded bg-black/80 px-1 py-0.5 font-mono text-[10px] text-zinc-100">
                      {formatDuration(length)}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-semibold text-zinc-100">
                          {plan.clip.title}
                          {plan.demo ? (
                            <span
                              title="Sample plan: it cannot be rendered or published."
                              className="ml-2 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300"
                            >
                              demo
                            </span>
                          ) : null}
                        </h3>
                        <p className="mt-0.5 truncate text-xs text-zinc-400">
                          {plan.source.title} · {formatDuration(plan.clip.startSec)} →{" "}
                          {formatDuration(plan.clip.endSec)} · {plan.clip.fit} · {plan.clip.privacy}
                        </p>
                      </div>
                      <StatusBadge status={plan.status} />
                    </div>

                    {plan.clip.description ? (
                      <p className="mt-2 line-clamp-2 text-xs text-zinc-400">{plan.clip.description}</p>
                    ) : null}

                    {plan.clip.tags.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {plan.clip.tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded bg-zinc-800 px-1.5 py-0.5 text-[11px] text-zinc-300"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    ) : null}

                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-400">
                      {plan.scheduledAt ? (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          {formatDateTime(plan.scheduledAt, timeZone)}
                        </span>
                      ) : (
                        <span>Not scheduled</span>
                      )}
                      {plan.output ? (
                        <span>
                          {formatBytes(plan.output.sizeBytes)} ·{" "}
                          {formatDuration(plan.output.durationSec)}
                        </span>
                      ) : null}
                      {plan.published ? (
                        <span>Published {formatDateTime(plan.published.publishedAt, timeZone)}</span>
                      ) : null}
                    </div>

                    {running ? (
                      <div className="mt-3">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                          <div
                            className="h-full rounded-full bg-red-500 transition-all"
                            style={{ width: `${Math.max(4, plan.progress ?? 0)}%` }}
                          />
                        </div>
                        <p className="mt-1 text-[11px] text-zinc-500">
                          {plan.status === "downloading" ? "Downloading source" : null}
                          {plan.status === "cutting" ? "Cutting clip" : null}
                          {plan.status === "publishing" ? "Uploading to YouTube" : null}
                          {plan.progress !== undefined ? ` · ${plan.progress}%` : ""}
                        </p>
                      </div>
                    ) : null}

                    {plan.status === "failed" && plan.error ? (
                      <p className="mt-2 rounded-lg border border-red-900/60 bg-red-950/30 px-2.5 py-1.5 text-xs text-red-300">
                        {plan.error}
                      </p>
                    ) : null}

                    {schedulingId === plan.id ? (
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <input
                          type="datetime-local"
                          value={scheduleValue}
                          onChange={(event) => setScheduleValue(event.target.value)}
                          className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            const iso = localInputToIso(scheduleValue, timeZone);
                            if (!iso) {
                              setMessage("Pick a valid date and time.");
                              return;
                            }
                            setSchedulingId(null);
                            void call(
                              plan.id,
                              `/api/plans/${plan.id}`,
                              {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ scheduledAt: iso }),
                              },
                              "Schedule saved.",
                            );
                          }}
                          className={buttonStyles.small}
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setSchedulingId(null)}
                          className={buttonStyles.ghost}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : null}

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {plan.status === "draft" ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void call(
                              plan.id,
                              `/api/plans/${plan.id}`,
                              {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ action: "approve" }),
                              },
                              "Plan approved.",
                            )
                          }
                          className={buttonStyles.small}
                        >
                          <Check className="h-3.5 w-3.5" />
                          Approve
                        </button>
                      ) : null}

                      {plan.status === "approved" && !plan.demo ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void call(plan.id, `/api/plans/${plan.id}/run`, json({ action: "prepare" }))
                          }
                          className={buttonStyles.small}
                        >
                          <Play className="h-3.5 w-3.5" />
                          Render now
                        </button>
                      ) : null}

                      {["approved", "ready"].includes(plan.status) && !plan.demo ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void call(plan.id, `/api/plans/${plan.id}/run`, json({ action: "auto" }))
                          }
                          className={buttonStyles.small}
                        >
                          <Send className="h-3.5 w-3.5" />
                          Publish now
                        </button>
                      ) : null}

                      {["approved", "ready"].includes(plan.status) ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSchedulingId(plan.id);
                            setScheduleValue(
                              plan.scheduledAt ? toLocalInputValue(plan.scheduledAt, timeZone) : "",
                            );
                          }}
                          className={buttonStyles.small}
                        >
                          <Calendar className="h-3.5 w-3.5" />
                          {plan.scheduledAt ? "Reschedule" : "Schedule"}
                        </button>
                      ) : null}

                      {plan.status === "failed" && !plan.demo ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void call(plan.id, `/api/plans/${plan.id}/run`, json({ action: "auto" }))
                          }
                          className={buttonStyles.small}
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Retry
                        </button>
                      ) : null}

                      {plan.published ? (
                        <a
                          href={plan.published.url}
                          target="_blank"
                          rel="noreferrer"
                          className={buttonStyles.small}
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Open on YouTube
                        </a>
                      ) : null}

                      {!running && plan.status !== "published" ? (
                        <Link href={`/studio?id=${plan.id}`} className={buttonStyles.small}>
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </Link>
                      ) : null}

                      <button
                        type="button"
                        disabled={busy || running}
                        onClick={() => {
                          if (!window.confirm(`Delete "${plan.clip.title}"?`)) return;
                          void call(plan.id, `/api/plans/${plan.id}`, { method: "DELETE" }, "Plan deleted.");
                        }}
                        className={`${buttonStyles.ghost} ml-auto text-red-300`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>

                      <button
                        type="button"
                        onClick={() => setExpandedId(expanded ? null : plan.id)}
                        className={buttonStyles.ghost}
                      >
                        {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        Details
                      </button>
                    </div>
                  </div>
                </div>

                {expanded ? (
                  <div className="border-t border-zinc-800 bg-zinc-950/60 p-4">
                    <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
                      <div>
                        {plan.output ? (
                          <video
                            controls
                            preload="metadata"
                            poster={plan.output.poster ? `/api/plans/${plan.id}/media?type=poster` : undefined}
                            src={`/api/plans/${plan.id}/media?type=video`}
                            className="aspect-[9/16] w-full rounded-lg bg-black"
                          />
                        ) : (
                          <p className="text-xs text-zinc-500">
                            No rendered clip yet. Approve the plan and run the pipeline to generate it.
                          </p>
                        )}
                      </div>
                      <div>
                        <p className="mb-2 text-xs font-medium text-zinc-400">Log</p>
                        <ul className="max-h-56 space-y-1 overflow-y-auto font-mono text-[11px]">
                          {plan.logs.map((entry, index) => (
                            <li
                              key={`${entry.at}-${index}`}
                              className={
                                entry.level === "error"
                                  ? "text-red-300"
                                  : entry.level === "warn"
                                    ? "text-amber-300"
                                    : "text-zinc-400"
                              }
                            >
                              {formatDateTime(entry.at, timeZone)} · {entry.message}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
