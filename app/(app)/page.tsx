import {
  AlertTriangle,
  CalendarClock,
  Eye,
  Lightbulb,
  ListChecks,
  Scissors,
  Sparkles,
  Terminal,
  Users,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { AreaChart, BarList, Sparkline } from "@/components/charts";
import { RunSchedulerButton } from "@/components/RunSchedulerButton";
import { ToolsCard } from "@/components/ToolsCard";
import {
  Alert,
  Badge,
  buttonStyles,
  Card,
  CardHeader,
  DemoBanner,
  Dot,
  EmptyState,
  PageHeader,
  STATUS_LABELS,
  StatusBadge,
  type Tone,
} from "@/components/ui";
import { loadDashboard } from "@/lib/data";
import { formatCount, formatDateTime, formatDuration, zonedParts } from "@/lib/format";
import { localDayKey, nextPostSlot, startOfWeekKey } from "@/lib/schedule";
import type { PlanStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

const PIPELINE: { status: PlanStatus; tone: Tone }[] = [
  { status: "draft", tone: "neutral" },
  { status: "approved", tone: "info" },
  { status: "downloading", tone: "progress" },
  { status: "cutting", tone: "progress" },
  { status: "ready", tone: "ok" },
  { status: "publishing", tone: "warn" },
  { status: "published", tone: "brand" },
  { status: "failed", tone: "danger" },
];

const LEVEL_TONES = { info: "neutral", warn: "warn", error: "danger" } as const;

function shortDay(day: string): string {
  const date = new Date(`${day}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return day;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(date);
}

function longDate(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone,
  }).format(date);
}

function greeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export default async function DashboardPage() {
  const { status, plans, activity, hasDemo, views } = await loadDashboard();
  const { timezone, postHours, minGapMinutes } = status.scheduler;
  const channel = status.channel;
  const now = new Date();

  const upcoming = plans
    .filter((plan) => plan.scheduledAt && ["approved", "ready"].includes(plan.status))
    .sort((a, b) => (a.scheduledAt ?? "").localeCompare(b.scheduledAt ?? ""))
    .slice(0, 6);

  const nextSlot = nextPostSlot(
    now,
    postHours,
    timezone,
    plans.filter((plan) => plan.scheduledAt).map((plan) => new Date(plan.scheduledAt as string)),
    minGapMinutes,
  );

  const series = views.series;
  const views28 = series.reduce((total, point) => total + point.views, 0);
  const subscribers28 = series.reduce((total, point) => total + point.subscribers, 0);
  const bestDay = series.reduce<{ day: string; views: number } | null>(
    (best, point) => (!best || point.views > best.views ? point : best),
    null,
  );
  const weekStart = startOfWeekKey(now, timezone);
  const publishedThisWeek = plans.filter(
    (plan) =>
      plan.published &&
      localDayKey(new Date(plan.published.publishedAt), timezone) >= weekStart,
  ).length;

  const failedPlans = plans.filter((plan) => plan.status === "failed");
  const toolsMissing =
    status.tools !== null && (!status.tools.ytdlp.available || !status.tools.ffmpeg.available);

  const kpis = [
    {
      label: "Subscribers",
      value: formatCount(channel?.subscribers ?? 0),
      hint: subscribers28 > 0 ? `+${formatCount(subscribers28)} in 28 days` : channel?.title ?? "No channel",
      icon: Users,
      spark: series.map((point) => point.subscribers),
      tone: "ok" as Tone,
    },
    {
      label: "Views (28 days)",
      value: formatCount(views28),
      hint: views.available
        ? `Best day: ${bestDay ? formatCount(bestDay.views) : "—"}`
        : (views.reason ?? "Analytics unavailable"),
      icon: Eye,
      spark: series.map((point) => point.views),
      tone: "brand" as Tone,
    },
    {
      label: "Shorts published",
      value: String(status.counts.published),
      hint: `${publishedThisWeek} this week · ${status.counts.ready} ready`,
      icon: ListChecks,
      spark: [],
      tone: "info" as Tone,
    },
    {
      label: "Next free slot",
      value: nextSlot
        ? new Intl.DateTimeFormat("en-GB", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
            timeZone: timezone,
          }).format(nextSlot)
        : "—",
      hint: nextSlot ? formatDateTime(nextSlot.toISOString(), timezone) : "No slot in the next week",
      icon: CalendarClock,
      spark: [],
      tone: "progress" as Tone,
    },
  ];

  return (
    <>
      <PageHeader
        eyebrow={
          <>
            <span>{longDate(now, timezone)}</span>
            <span>·</span>
            <span>
              {greeting(zonedParts(now, timezone).hour)}
              {channel ? `, ${channel.title}` : ""}
            </span>
          </>
        }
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

      <div className="mb-6 space-y-3">
        {status.mode === "demo" ? <DemoBanner hasDemo={hasDemo} /> : null}

        {failedPlans.length > 0 ? (
          <Alert
            tone="danger"
            icon={<AlertTriangle className="h-4 w-4" />}
            title={`${failedPlans.length} plan${failedPlans.length > 1 ? "s" : ""} failed`}
            description={failedPlans[0].error ?? "Open the queue to see the error and retry."}
            action={
              <Link href="/queue" className={buttonStyles.small}>
                Open queue
              </Link>
            }
          />
        ) : null}

        {toolsMissing ? (
          <Alert
            tone="warn"
            icon={<Wrench className="h-4 w-4" />}
            title="Pipeline tools are missing"
            description="yt-dlp and FFmpeg are needed to download sources and render clips."
            action={
              <Link href="/settings" className={buttonStyles.small}>
                Check tools
              </Link>
            }
          />
        ) : null}

        {!status.scheduler.enabled ? (
          <Alert
            tone="info"
            title="Auto-publish is off"
            description="Approved plans are rendered and published on their own once the scheduler is enabled."
            action={
              <Link href="/settings" className={buttonStyles.small}>
                Enable
              </Link>
            }
          />
        ) : null}

        {!status.ai.configured ? (
          <Alert
            tone="info"
            icon={<Sparkles className="h-4 w-4" />}
            title="No AI provider is configured"
            description="Connect any LLM (FreeLLMAPI, OpenCode Zen, OpenAI, Claude, Gemini, Ollama…) to unlock titles, clip ideas and the channel analyst."
            action={
              <Link href="/settings" className={buttonStyles.small}>
                Add provider
              </Link>
            }
          />
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label} className="p-4">
              <div className="flex items-center justify-between text-xs font-medium text-muted">
                <span>{kpi.label}</span>
                <Icon className="h-4 w-4 text-subtle" />
              </div>
              <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-fg">
                {kpi.value}
              </p>
              {kpi.spark.length > 1 ? (
                <div className="mt-2">
                  <Sparkline values={kpi.spark} tone={kpi.tone} id={kpi.label} />
                </div>
              ) : null}
              <p className="mt-2 truncate text-xs text-subtle">{kpi.hint}</p>
            </Card>
          );
        })}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title="Channel views"
            description={
              views.available
                ? `Last ${series.length} days · ${formatCount(views28)} views in total`
                : (views.reason ?? "Analytics are not available.")
            }
            action={
              <Link
                href="/analytics"
                className="shrink-0 whitespace-nowrap text-xs font-medium text-brand-soft hover:opacity-80"
              >
                Analytics
              </Link>
            }
          />
          <div className="p-4">
            <AreaChart
              points={series.map((point) => ({ label: shortDay(point.day), value: point.views }))}
              format={(value) => formatCount(value)}
            />
            {bestDay ? (
              <p className="mt-3 text-xs text-muted">
                Best day: <span className="font-medium text-fg">{shortDay(bestDay.day)}</span> with{" "}
                {formatCount(bestDay.views)} views · average{" "}
                {formatCount(views28 / Math.max(1, series.length))} per day
              </p>
            ) : null}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Pipeline"
            description="Every clip plan moves from draft to published"
            action={
              <Link
                href="/queue"
                className="shrink-0 whitespace-nowrap text-xs font-medium text-brand-soft hover:opacity-80"
              >
                Open queue
              </Link>
            }
          />
          <div className="p-4">
            <BarList
              items={PIPELINE.map((item) => ({
                label: STATUS_LABELS[item.status],
                value: status.counts[item.status],
                tone: item.tone,
              }))}
            />
          </div>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader
            title="Upcoming"
            description={
              nextSlot
                ? `Next free slot: ${formatDateTime(nextSlot.toISOString(), timezone)}`
                : "No free slot in the next week"
            }
            action={
              <Link
                href="/calendar"
                className="shrink-0 whitespace-nowrap text-xs font-medium text-brand-soft hover:opacity-80"
              >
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
            <ul className="divide-y divide-line">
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
                    <div className="h-10 w-16 shrink-0 rounded bg-elevated" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-fg">{plan.clip.title}</p>
                    <p className="truncate text-xs text-muted">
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

        <Card>
          <CardHeader title="AI & agents" description="Language models, coding agents, ideas" />
          <ul className="divide-y divide-line">
            <li className="flex items-center gap-3 px-4 py-3">
              <Sparkles className="h-4 w-4 shrink-0 text-brand-soft" />
              <div className="min-w-0 flex-1">
                <Link href="/ai" className="text-sm font-medium text-fg hover:underline">
                  AI Studio
                </Link>
                <p className="truncate text-xs text-muted">
                  {status.ai.configured
                    ? `${status.ai.provider} · ${status.ai.model}`
                    : "No provider configured"}
                </p>
              </div>
              <Badge tone={status.ai.configured ? "ok" : "neutral"}>
                {status.ai.configured ? "ready" : "off"}
              </Badge>
            </li>
            <li className="flex items-center gap-3 px-4 py-3">
              <Terminal className="h-4 w-4 shrink-0 text-info-soft" />
              <div className="min-w-0 flex-1">
                <Link href="/dev" className="text-sm font-medium text-fg hover:underline">
                  Dev Agent
                </Link>
                <p className="truncate text-xs text-muted">
                  {status.ai.devAgent
                    ? "Claude Code, Codex, OpenCode"
                    : "CLI disabled · MCP server available"}
                </p>
              </div>
              <Badge tone={status.ai.mcpToken ? "ok" : "warn"}>
                {status.ai.mcpToken ? "MCP secured" : "MCP open"}
              </Badge>
            </li>
            <li className="flex items-center gap-3 px-4 py-3">
              <Lightbulb className="h-4 w-4 shrink-0 text-warn-soft" />
              <div className="min-w-0 flex-1">
                <Link href="/ideas" className="text-sm font-medium text-fg hover:underline">
                  Ideas
                </Link>
                <p className="truncate text-xs text-muted">
                  {status.ideas.inbox > 0
                    ? `${status.ideas.inbox} waiting to be mixed`
                    : "Write what you want to change or add"}
                </p>
              </div>
              <Badge tone={status.ideas.inbox > 0 ? "warn" : "neutral"}>
                {status.ideas.total}
              </Badge>
            </li>
          </ul>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader title="Recent activity" />
          {activity.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted">No activity yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {activity.slice(0, 8).map((entry) => (
                <li key={entry.id} className="flex gap-3 px-4 py-2.5">
                  <span className="mt-1.5">
                    <Dot tone={LEVEL_TONES[entry.level]} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs text-fg-soft">{entry.message}</p>
                    <p className="text-[11px] text-subtle">{formatDateTime(entry.at, timezone)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <ToolsCard />
      </div>
    </>
  );
}
