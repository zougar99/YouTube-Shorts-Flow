"use client";

import { Play } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonStyles } from "./ui";

interface TickResult {
  skipped?: string;
  prepared: string[];
  published: string[];
  deferred: { id: string; reason: string }[];
}

const SKIP_LABELS: Record<string, string> = {
  "already-running": "A scheduler run is already in progress.",
  "auto-publish-disabled": "Auto-publish is disabled (ENABLE_AUTO_PUBLISH).",
  "scheduler-disabled": "The scheduler is turned off in Settings.",
};

export function RunSchedulerButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const run = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/scheduler/run", { method: "POST" });
      const data = (await response.json()) as TickResult & { error?: string };
      if (!response.ok) {
        setMessage(data.error ?? "Scheduler run failed.");
      } else if (data.skipped) {
        setMessage(SKIP_LABELS[data.skipped] ?? data.skipped);
      } else {
        setMessage(
          `Done: ${data.prepared.length} rendered, ${data.published.length} published, ${data.deferred.length} deferred.`,
        );
      }
      router.refresh();
    } catch {
      setMessage("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={run} disabled={busy} className={buttonStyles.secondary}>
        <Play className="h-4 w-4" />
        {busy ? "Running…" : "Run scheduler now"}
      </button>
      {message ? <span className="text-xs text-zinc-400">{message}</span> : null}
    </div>
  );
}
