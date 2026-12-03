import { QueueBoard } from "@/components/QueueBoard";
import { DemoBanner, PageHeader } from "@/components/ui";
import { getAuthMode } from "@/lib/youtube";
import { getSettings, listPlans } from "@/lib/store";

export const dynamic = "force-dynamic";

export const metadata = { title: "Queue" };

export default async function QueuePage() {
  const [plans, settings, mode] = await Promise.all([listPlans(), getSettings(), getAuthMode()]);

  return (
    <>
      <PageHeader
        title="Queue"
        description="Review, render, schedule and publish your clip plans. Running jobs update automatically."
      />
      {mode === "demo" && plans.some((plan) => plan.demo) ? <DemoBanner hasDemo /> : null}
      <QueueBoard initialPlans={plans} timeZone={settings.scheduler.timezone} />
    </>
  );
}
