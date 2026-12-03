import {
  CalendarClock,
  Eye,
  Film,
  ListChecks,
  Scissors,
  Users,
} from "lucide-react";
import Link from "next/link";
import { RunSchedulerButton } from "@/components/RunSchedulerButton";
import { ToolsCard } from "@/components/ToolsCard";
import {
  buttonStyles,
  Card,
  CardHeader,
  DemoBanner,
  EmptyState,
  PageHeader,
  STATUS_LABELS,
  StatusBadge,
} from "@/components/ui";
import { loadDashboard } from "@/lib/data";
import { formatCount, formatDateTime, formatDuration } from "@/lib/format";
import { nextPostSlot } from "@/lib/schedule";
import type { PlanStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

const PIPELINE_ORDER: PlanStatus[] = [
  "draft",
  "approved",
  "downloading",
  "cutting",
  "ready",
  "publishing",
  "published",
  "failed",
];

const LEVEL_STYLES = {
  info: "bg-zinc-500",
  warn: "bg-amber-400",
  error: "bg-red-500",
} as const;

export default async function DashboardPage() {
  const { status, plans, activity, hasDemo } = await loadDashboard();
  const { timezone, postHours, minGapMinutes } = status.scheduler;
  const channel = status.channel;

  const upcoming = plans
    .filter((plan) => plan.scheduledAt && ["approved", "ready"].includes(plan.status))
    .sort((a, b) => (a.scheduledAt ?? "").localeCompare(b.scheduledAt ?? ""))
    .slice(0, 6);

  const nextSlot = nextPostSlot(
    new Date(),
    postHours,
    timezone,
    plans.filter((plan) => plan.scheduledAt).map((plan) => new Date(plan.scheduledAt as string)),
    minGapMinutes,
  );

  const kpis = [
    {
      label: "Subscribers",
      value: formatCount(channel?.subscribers ?? 0),
      hint: channel ? channel.title : "No channel connected",
      icon: Users,
    },
    {
      label: "Total views",
      value: formatCount(channel?.views ?? 0),
      hint: "Channel lifetime",
      icon: Eye,
    },
    {
      label: "Channel videos",
      value: formatCount(channel?.videos ?? 0),
      hint: "Long-form and Shorts",
      icon: Film,
    },
    {
      label: "Shorts published",
      value: String(status.counts.published),
      hint: `${status.counts.ready} ready · ${status.counts.approved} approved`,
      icon: ListChecks,
    },
  ];

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Turn your long-form videos into Shorts: clip, caption, schedule, publish."
        actions={
          <>
            <RunSchedulerButton />
            <Link href="/studio" className={buttonStyles.primary}>
              <Scissors className="h-4 w-4" />
              New clip
            </Link>
          </>
        }
      />

      {status.mode === "demo" ? <DemoBanner hasDemo={hasDemo} /> : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label} className="p-4">
              <div className="flex items-center justify-between text-sm text-zinc-400">
                <span>{kpi.label}</span>
                <Icon className="h-4 w-4" />
              </div>
              <p className="mt-2 text-2xl font-semibold tracking-tight">{kpi.value}</p>
              <p className="mt-1 truncate text-xs text-zinc-500">{kpi.hint}</p>
            </Card>
          );
        })}
      </div>

      <Card className="mt-6">
        <CardHeader
          title="Pipeline"
          description="Every clip plan moves from draft to published"
          action={
            <Link href="/queue" className="text-xs font-medium text-red-400 hover:text-red-300">
              Open queue
            </Link>
          }
        />
        <div className="grid grid-cols-2 gap-px bg-zinc-800 sm:grid-cols-4 xl:grid-cols-8">
          {PIPELINE_ORDER.map((state) => (
            <div key={state} className="bg-zinc-900/60 px-4 py-3">
              <p className="text-xs text-zinc-400">{STATUS_LABELS[state]}</p>
              <p className="mt-1 text-xl font-semibold">{status.counts[state]}</p>
            </div>
          ))}
        </div>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Upcoming"
            description={
              nextSlot
                ? `Next free slot: ${formatDateTime(nextSlot.toISOString(), timezone)}`
                : "No free slot in the next week"
            }
            action={
              <Link href="/calendar" className="text-xs font-medium text-red-400 hover:text-red-300">
                Calendar
              </Link>
            }
          />
          {upcoming.length === 0 ? (
            <EmptyState
              icon={<CalendarClock className="h-8 w-8" />}
              title="Nothing scheduled yet"
              description="Create a clip in the Studio and give it a publishing slot."
              action={
                <Link href="/studio" className={buttonStyles.secondary}>
                  <Scissors className="h-4 w-4" />
                  Create a clip
                </Link>
              }
            />
          ) : (
            <ul className="divide-y divide-zinc-800">
              {upcoming.map((plan) => (
                <li key={plan.id} className="flex items-center gap-3 px-4 py-3">
                  {plan.source.thumbnail ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={plan.source.thumbnail}
                      alt=""
                      className="h-10 w-16 shrink-0 rounded object-cover"
                    />
                  ) : (
                    <div className="h-10 w-16 shrink-0 rounded bg-zinc-800" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-zinc-100">{plan.clip.title}</p>
                    <p className="truncate text-xs text-zinc-400">
                      {formatDateTime(plan.scheduledAt as string, timezone)} ·{" "}
                      {formatDuration(plan.clip.endSec - plan.clip.startSec)} · {plan.clip.privacy}
                    </p>
                  </div>
                  <StatusBadge status={plan.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Recent activity" />
            {activity.length === 0 ? (
              <p className="px-4 py-6 text-sm text-zinc-400">No activity yet.</p>
            ) : (
              <ul className="divide-y divide-zinc-800">
                {activity.slice(0, 8).map((entry) => (
                  <li key={entry.id} className="flex gap-3 px-4 py-2.5">
                    <span
                      className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${LEVEL_STYLES[entry.level]}`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs text-zinc-200">{entry.message}</p>
                      <p className="text-[11px] text-zinc-500">
                        {formatDateTime(entry.at, timezone)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <ToolsCard />
        </div>
      </div>
    </>
  );
}
