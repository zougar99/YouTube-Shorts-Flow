import Link from "next/link";
import { StudioForm } from "@/components/StudioForm";
import { buttonStyles, Card, DemoBanner, PageHeader } from "@/components/ui";
import { loadChannelData } from "@/lib/data";
import { env } from "@/lib/env";
import { nextPostSlot } from "@/lib/schedule";
import { getPlan, getSettings, listPlans } from "@/lib/store";
import { ACTIVE_STATUSES } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata = { title: "Clip Studio" };

export default async function StudioPage(props: {
  searchParams: Promise<{ videoId?: string; id?: string }>;
}) {
  const { videoId, id } = await props.searchParams;
  const [channelData, settings, plans] = await Promise.all([
    loadChannelData(50),
    getSettings(),
    listPlans(),
  ]);

  const plan = id ? await getPlan(id) : null;
  const locked = plan ? plan.status === "published" || ACTIVE_STATUSES.includes(plan.status) : false;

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
        <Card className="border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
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
          defaults={settings.defaults}
          nextSlot={slot ? slot.toISOString() : null}
          timeZone={timezone}
          canDownload={env.enableClipDownload}
        />
      )}

      {id && !plan ? (
        <Card className="p-6 text-sm text-zinc-400">
          This plan does not exist anymore.{" "}
          <Link href="/queue" className={buttonStyles.ghost}>
            Back to the queue
          </Link>
        </Card>
      ) : null}
    </>
  );
}
