import { BarChart3, Info } from "lucide-react";
import Link from "next/link";
import { AreaChart } from "@/components/charts";
import { Card, CardHeader, DemoBanner, EmptyState, PageHeader } from "@/components/ui";
import { loadAnalyticsData } from "@/lib/data";
import { formatCount, formatDate, formatDuration } from "@/lib/format";
import { getSettings } from "@/lib/store";

export const dynamic = "force-dynamic";

export const metadata = { title: "Analytics" };

function shortDay(day: string): string {
  const date = new Date(`${day}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return day;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(date);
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
          <p className="text-sm text-muted">Views (28 days)</p>
          <p className="mt-2 text-2xl font-semibold">{formatCount(views28)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-muted">Watch time (28 days)</p>
          <p className="mt-2 text-2xl font-semibold">{formatCount(watchHours)} h</p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-muted">Subscribers gained (28 days)</p>
          <p className="mt-2 text-2xl font-semibold">{formatCount(subscribers28)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-sm text-muted">Shorts published here</p>
          <p className="mt-2 text-2xl font-semibold">{data.totals.count}</p>
          <p className="mt-1 text-xs text-subtle">
            {formatCount(data.totals.views)} views · {formatCount(data.totals.likes)} likes
          </p>
        </Card>
      </div>

      {data.analytics.available ? (
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader
              title="Daily views"
              description={`Last ${series.length} days · ${formatCount(views28)} in total`}
            />
            <div className="p-4">
              <AreaChart
                points={series.map((point) => ({ label: shortDay(point.day), value: point.views }))}
                format={(value) => formatCount(value)}
              />
            </div>
          </Card>
          <Card>
            <CardHeader
              title="Subscribers gained"
              description={`Last ${series.length} days · ${formatCount(subscribers28)} in total`}
            />
            <div className="p-4">
              <AreaChart
                points={series.map((point) => ({
                  label: shortDay(point.day),
                  value: point.subscribers,
                }))}
                tone="ok"
                format={(value) => formatCount(value)}
              />
            </div>
          </Card>
        </div>
      ) : (
        <Card className="mt-6 p-4">
          <div className="flex items-start gap-3 text-sm text-muted">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-subtle" />
            <p>
              {data.analytics.reason}{" "}
              <Link href="/settings" className="text-brand-soft hover:opacity-80">
                Open settings
              </Link>
            </p>
          </div>
        </Card>
      )}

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
                    <span className="truncate text-fg-soft">{video.title}</span>
                    <span className="shrink-0 text-muted">
                      {formatCount(video.views)} · {formatDuration(video.durationSec)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-elevated">
                    <div
                      className="h-full rounded-full bg-brand/80"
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
                <thead className="border-b border-line text-xs uppercase text-subtle">
                  <tr>
                    <th className="px-4 py-2">Title</th>
                    <th className="px-4 py-2">Published</th>
                    <th className="px-4 py-2 text-right">Views</th>
                    <th className="px-4 py-2 text-right">Likes</th>
                    <th className="px-4 py-2 text-right">Comments</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.published.map(({ plan, stats }) => (
                    <tr key={plan.id}>
                      <td className="max-w-48 truncate px-4 py-2 text-fg">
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
                      <td className="px-4 py-2 text-xs text-muted">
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
