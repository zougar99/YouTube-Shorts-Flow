import { BarChart3, Info } from "lucide-react";
import Link from "next/link";
import { Card, CardHeader, DemoBanner, EmptyState, PageHeader } from "@/components/ui";
import { loadAnalyticsData } from "@/lib/data";
import { formatCount, formatDate, formatDuration } from "@/lib/format";
import { getSettings } from "@/lib/store";
import type { AnalyticsPoint } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata = { title: "Analytics" };

function DailyViewsChart({ series }: { series: AnalyticsPoint[] }) {
  if (series.length === 0) return null;
  const width = 720;
  const height = 190;
  const padding = 8;
  const baseline = height - 22;
  const max = Math.max(...series.map((point) => point.views), 1);
  const barWidth = (width - padding * 2) / series.length;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-48 w-full"
      role="img"
      aria-label="Daily views over the last 28 days"
    >
      {series.map((point, index) => {
        const barHeight = Math.max(2, (point.views / max) * (baseline - 8));
        return (
          <rect
            key={point.day}
            x={padding + index * barWidth + 1}
            y={baseline - barHeight}
            width={Math.max(1, barWidth - 2)}
            height={barHeight}
            rx={2}
            className="fill-red-500/80"
          >
            <title>{`${point.day}: ${formatCount(point.views)} views`}</title>
          </rect>
        );
      })}
      <text x={padding} y={height - 6} className="fill-zinc-500 text-[10px]">
        {series[0].day}
      </text>
      <text x={width - padding} y={height - 6} textAnchor="end" className="fill-zinc-500 text-[10px]">
        {series[series.length - 1].day}
      </text>
    </svg>
  );
}

export default async function AnalyticsPage() {
  const [data, settings] = await Promise.all([loadAnalyticsData(), getSettings()]);
  const timezone = settings.scheduler.timezone;
  const series = data.analytics.series;
  const views28 = series.reduce((sum, point) => sum + point.views, 0);
  const watchHours = Math.round(series.reduce((sum, point) => sum + point.watchMinutes, 0) / 60);
  const subscribers28 = series.reduce((sum, point) => sum + point.subscribers, 0);
  const topMax = Math.max(...data.topVideos.map((video) => video.views), 1);

  return (
    <>
      <PageHeader
        title="Analytics"
        description="Channel performance and how the Shorts published from this app are doing."
      />
      {data.mode === "demo" ? <DemoBanner /> : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <p className="text-sm text-zinc-400">Views (28 days)</p>
          <p className="mt-2 text-2xl font-semibold">{formatCount(views28)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-zinc-400">Watch time (28 days)</p>
          <p className="mt-2 text-2xl font-semibold">{formatCount(watchHours)} h</p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-zinc-400">Subscribers gained (28 days)</p>
          <p className="mt-2 text-2xl font-semibold">{formatCount(subscribers28)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-zinc-400">Shorts published here</p>
          <p className="mt-2 text-2xl font-semibold">{data.totals.count}</p>
          <p className="mt-1 text-xs text-zinc-500">
            {formatCount(data.totals.views)} views · {formatCount(data.totals.likes)} likes
          </p>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader title="Daily views" description="Last 28 days" />
        <div className="p-4">
          {data.analytics.available ? (
            <DailyViewsChart series={series} />
          ) : (
            <div className="flex items-start gap-3 text-sm text-zinc-400">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" />
              <p>
                {data.analytics.reason}{" "}
                <Link href="/settings" className="text-red-400 hover:text-red-300">
                  Open settings
                </Link>
              </p>
            </div>
          )}
        </div>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Top videos" description="By total views" />
          {data.topVideos.length === 0 ? (
            <EmptyState icon={<BarChart3 className="h-8 w-8" />} title="No videos loaded" />
          ) : (
            <ul className="space-y-3 p-4">
              {data.topVideos.map((video) => (
                <li key={video.id}>
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="truncate text-zinc-200">{video.title}</span>
                    <span className="shrink-0 text-zinc-400">
                      {formatCount(video.views)} · {formatDuration(video.durationSec)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-red-500/80"
                      style={{ width: `${Math.max(2, (video.views / topMax) * 100)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Shorts published from Shorts Flow" />
          {data.published.length === 0 ? (
            <EmptyState
              title="Nothing published yet"
              description="Published Shorts and their stats will show up here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-800 text-xs uppercase text-zinc-500">
                  <tr>
                    <th className="px-4 py-2">Title</th>
                    <th className="px-4 py-2">Published</th>
                    <th className="px-4 py-2 text-right">Views</th>
                    <th className="px-4 py-2 text-right">Likes</th>
                    <th className="px-4 py-2 text-right">Comments</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800">
                  {data.published.map(({ plan, stats }) => (
                    <tr key={plan.id}>
                      <td className="max-w-48 truncate px-4 py-2 text-zinc-100">
                        {plan.published ? (
                          <a
                            href={plan.published.url}
                            target="_blank"
                            rel="noreferrer"
                            className="hover:underline"
                          >
                            {plan.clip.title}
                          </a>
                        ) : (
                          plan.clip.title
                        )}
                      </td>
                      <td className="px-4 py-2 text-xs text-zinc-400">
                        {plan.published ? formatDate(plan.published.publishedAt, timezone) : "—"}
                      </td>
                      <td className="px-4 py-2 text-right">{stats ? formatCount(stats.views) : "—"}</td>
                      <td className="px-4 py-2 text-right">{stats ? formatCount(stats.likes) : "—"}</td>
                      <td className="px-4 py-2 text-right">
                        {stats ? formatCount(stats.comments) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
