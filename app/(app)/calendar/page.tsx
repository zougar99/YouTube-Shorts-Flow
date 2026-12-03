import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { formatDate, formatTime } from "@/lib/format";
import {
  addDaysToKey,
  localDayKey,
  publishedCountForDay,
  startOfWeekKey,
  zonedTimeToUtc,
} from "@/lib/schedule";
import { getSettings, listPlans } from "@/lib/store";
import type { ClipPlan } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata = { title: "Calendar" };

function keyToDate(key: string, timeZone: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return zonedTimeToUtc(year, month, day, 12, 0, timeZone);
}

function weekdayLabel(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short" }).format(date);
}

export default async function CalendarPage(props: {
  searchParams: Promise<{ week?: string }>;
}) {
  const { week } = await props.searchParams;
  const [settings, plans] = await Promise.all([getSettings(), listPlans()]);
  const { timezone, postHours, dailyPostLimit } = settings.scheduler;

  const todayKey = localDayKey(new Date(), timezone);
  const requested = week && /^\d{4}-\d{2}-\d{2}$/.test(week) ? week : todayKey;
  const weekStart = startOfWeekKey(keyToDate(requested, timezone), timezone);
  const days = Array.from({ length: 7 }, (_, index) => addDaysToKey(weekStart, index));

  const byDay = new Map<string, ClipPlan[]>();
  for (const plan of plans) {
    const iso = plan.scheduledAt ?? plan.published?.publishedAt;
    if (!iso) continue;
    const key = localDayKey(new Date(iso), timezone);
    const list = byDay.get(key) ?? [];
    if (!list.some((candidate) => candidate.id === plan.id)) list.push(plan);
    byDay.set(key, list);
  }

  const previous = addDaysToKey(weekStart, -7);
  const next = addDaysToKey(weekStart, 7);

  return (
    <>
      <PageHeader
        title="Calendar"
        description={`Posting hours: ${postHours.map((hour) => `${String(hour).padStart(2, "0")}:00`).join(" · ")} (${timezone}) · up to ${dailyPostLimit} per day`}
        actions={
          <div className="flex items-center gap-2">
            <Link href={`/calendar?week=${previous}`} className="rounded-lg border border-zinc-700 p-2 hover:bg-zinc-800" aria-label="Previous week">
              <ChevronLeft className="h-4 w-4" />
            </Link>
            <Link href="/calendar" className="rounded-lg border border-zinc-700 px-3 py-2 text-sm hover:bg-zinc-800">
              This week
            </Link>
            <Link href={`/calendar?week=${next}`} className="rounded-lg border border-zinc-700 p-2 hover:bg-zinc-800" aria-label="Next week">
              <ChevronRight className="h-4 w-4" />
            </Link>
          </div>
        }
      />

      <div className="grid gap-3 md:grid-cols-7">
        {days.map((key) => {
          const date = keyToDate(key, timezone);
          const items = (byDay.get(key) ?? []).sort((a, b) =>
            (a.scheduledAt ?? a.published?.publishedAt ?? "").localeCompare(
              b.scheduledAt ?? b.published?.publishedAt ?? "",
            ),
          );
          const posted = publishedCountForDay(plans, key, timezone);
          const isToday = key === todayKey;

          return (
            <Card
              key={key}
              className={`flex min-h-44 flex-col ${isToday ? "border-red-500/50" : ""}`}
            >
              <div className="border-b border-zinc-800 px-3 py-2">
                <p className="text-xs text-zinc-400">
                  {weekdayLabel(date, timezone)}{" "}
                  {isToday ? <span className="text-red-400">· today</span> : null}
                </p>
                <p className="text-sm font-medium">{formatDate(date.toISOString(), timezone)}</p>
                <p className="text-[11px] text-zinc-500">
                  {posted}/{dailyPostLimit} published
                </p>
              </div>
              <div className="flex-1 space-y-2 p-2">
                {items.length === 0 ? (
                  <p className="px-1 py-4 text-center text-xs text-zinc-600">—</p>
                ) : (
                  items.map((plan) => {
                    const iso = plan.scheduledAt ?? plan.published?.publishedAt ?? "";
                    return (
                      <Link
                        key={plan.id}
                        href="/queue"
                        className="block rounded-lg border border-zinc-800 bg-zinc-900 p-2 transition hover:border-zinc-700"
                      >
                        <p className="font-mono text-[11px] text-zinc-400">
                          {formatTime(iso, timezone)}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-xs font-medium text-zinc-100">
                          {plan.clip.title}
                        </p>
                        <div className="mt-1">
                          <StatusBadge status={plan.status} />
                        </div>
                      </Link>
                    );
                  })
                )}
              </div>
            </Card>
          );
        })}
      </div>

      {byDay.size === 0 ? (
        <Card className="mt-6">
          <EmptyState
            title="No clips scheduled"
            description="Give a plan a publishing slot from the Studio or the Queue to see it here."
          />
        </Card>
      ) : null}
    </>
  );
}
