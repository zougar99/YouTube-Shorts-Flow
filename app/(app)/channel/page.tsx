import { AlertTriangle } from "lucide-react";
import { VideoGrid } from "@/components/VideoGrid";
import { Card, DemoBanner, PageHeader } from "@/components/ui";
import { loadChannelData } from "@/lib/data";
import { formatCount } from "@/lib/format";
import { getSettings } from "@/lib/store";

export const dynamic = "force-dynamic";

export const metadata = { title: "Channel" };

export default async function ChannelPage() {
  const [data, settings] = await Promise.all([loadChannelData(50), getSettings()]);
  const channel = data.channel;

  return (
    <>
      <PageHeader
        title="Channel"
        description="Your uploads, sorted by momentum. Pick a long-form video and turn its best moment into a Short."
      />

      {data.mode === "demo" ? <DemoBanner /> : null}

      {data.error ? (
        <Card className="mb-6 border-red-900/60 bg-red-950/30 p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <div>
              <p className="text-sm font-medium text-red-200">Could not load the channel</p>
              <p className="mt-1 text-sm text-red-300/80">{data.error}</p>
            </div>
          </div>
        </Card>
      ) : null}

      {channel ? (
        <Card className="mb-6 flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
          {channel.thumbnail ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={channel.thumbnail} alt="" className="h-14 w-14 rounded-full object-cover" />
          ) : (
            <div className="h-14 w-14 rounded-full bg-zinc-800" />
          )}
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-semibold">{channel.title}</h2>
            <p className="text-sm text-zinc-400">{channel.handle ?? channel.id}</p>
          </div>
          <dl className="flex gap-6 text-sm">
            <div>
              <dt className="text-zinc-400">Subscribers</dt>
              <dd className="font-semibold">{formatCount(channel.subscribers)}</dd>
            </div>
            <div>
              <dt className="text-zinc-400">Views</dt>
              <dd className="font-semibold">{formatCount(channel.views)}</dd>
            </div>
            <div>
              <dt className="text-zinc-400">Videos</dt>
              <dd className="font-semibold">{formatCount(channel.videos)}</dd>
            </div>
          </dl>
        </Card>
      ) : null}

      <VideoGrid videos={data.videos} timeZone={settings.scheduler.timezone} />
    </>
  );
}
