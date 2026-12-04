import Link from "next/link";
import { StudioForm, type StudioPrefill } from "@/components/StudioForm";
import { buttonStyles, Card, DemoBanner, PageHeader } from "@/components/ui";
import { loadChannelData } from "@/lib/data";
import { env } from "@/lib/env";
import { formatDuration, parseTags, parseTimecode } from "@/lib/format";
import { nextPostSlot } from "@/lib/schedule";
import { getActiveAiConnection, getPlan, getSettings, listPlans } from "@/lib/store";
import { peekTools } from "@/lib/tools";
import { ACTIVE_STATUSES } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata = { title: "Clip Studio" };

function text(value: string | undefined, max: number): string | undefined {
  const trimmed = (value ?? "").trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

export default async function StudioPage(props: {
  searchParams: Promise<{
    videoId?: string;
    id?: string;
    title?: string;
    description?: string;
    tags?: string;
    caption?: string;
    start?: string;
    end?: string;
  }>;
}) {
  const params = await props.searchParams;
  const { videoId, id } = params;
  const [channelData, settings, plans, aiConnection] = await Promise.all([
    loadChannelData(50),
    getSettings(),
    listPlans(),
    getActiveAiConnection(),
  ]);

  const plan = id ? await getPlan(id) : null;
  const locked = plan ? plan.status === "published" || ACTIVE_STATUSES.includes(plan.status) : false;

  // Values pre-filled by the AI Studio (titles, clip ideas).
  const startSec = parseTimecode(params.start ?? "");
  const endSec = parseTimecode(params.end ?? "");
  const prefill: StudioPrefill | undefined = plan
    ? undefined
    : {
        title: text(params.title, 100),
        description: text(params.description, 5000),
        tags: params.tags ? parseTags(params.tags).join(" ") : undefined,
        caption: text(params.caption, 120),
        start: startSec !== null ? formatDuration(startSec) : undefined,
        end: endSec !== null ? formatDuration(endSec) : undefined,
      };

  const { timezone, postHours, minGapMinutes } = settings.scheduler;
  const slot = nextPostSlot(
    new Date(),
    postHours,
    timezone,
    plans
      .filter((candidate) => candidate.scheduledAt && candidate.status !== "published")
      .map((candidate) => new Date(candidate.scheduledAt as string)),
    minGapMinutes,
  );

  return (
    <>
      <PageHeader
        title={plan ? "Edit clip plan" : "Clip Studio"}
        description={
          plan
            ? "Change the timing, the text or the schedule. Changing the timing requires a new render."
            : "Pick a moment from one of your videos and turn it into a vertical Short."
        }
      />

      {channelData.mode === "demo" ? <DemoBanner /> : null}

      {locked ? (
        <Card className="border-warn/30 bg-warn/10 p-4 text-sm text-warn-soft">
          This plan is {plan?.status === "published" ? "already published" : "currently running"} and
          cannot be edited.{" "}
          <Link href="/queue" className="underline">
            Back to the queue
          </Link>
        </Card>
      ) : (
        <StudioForm
          videos={channelData.videos}
          initialVideoId={videoId}
          initialPlan={plan ?? undefined}
          prefill={prefill}
          defaults={settings.defaults}
          nextSlot={slot ? slot.toISOString() : null}
          timeZone={timezone}
          canDownload={env.enableClipDownload}
          subtitlesSupported={peekTools()?.ffmpegAss ?? true}
          aiConfigured={Boolean(aiConnection)}
          existingPlans={plans.map((candidate) => ({
            id: candidate.id,
            source: {
              type: candidate.source.type,
              videoId: candidate.source.videoId,
              path: candidate.source.path,
            },
            clip: {
              startSec: candidate.clip.startSec,
              endSec: candidate.clip.endSec,
              title: candidate.clip.title,
            },
            status: candidate.status,
          }))}
        />
      )}

      {id && !plan ? (
        <Card className="p-6 text-sm text-muted">
          This plan does not exist anymore.{" "}
          <Link href="/queue" className={buttonStyles.ghost}>
            Back to the queue
          </Link>
        </Card>
      ) : null}
    </>
  );
}
