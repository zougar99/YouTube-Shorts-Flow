"use client";

import { LogOut, Sparkles, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonStyles } from "./ui";

export function DisconnectButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const disconnect = async () => {
    if (!window.confirm("Disconnect your YouTube account from this app?")) return;
    setBusy(true);
    try {
      await fetch("/api/youtube/disconnect", { method: "POST" });
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <button type="button" onClick={() => void disconnect()} disabled={busy} className={buttonStyles.danger}>
      <LogOut className="h-4 w-4" />
      {busy ? "Disconnecting…" : "Disconnect"}
    </button>
  );
}

export function DemoDataButtons({ hasDemo }: { hasDemo: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const run = async (action: "seed" | "clear") => {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = (await response.json()) as { error?: string; count?: number };
      if (!response.ok) {
        setMessage(data.error ?? "Request failed.");
      } else {
        setMessage(action === "seed" ? `Loaded ${data.count ?? 0} demo plans.` : "Demo data removed.");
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
      <button type="button" onClick={() => void run("seed")} disabled={busy} className={buttonStyles.secondary}>
        <Sparkles className="h-4 w-4" />
        Load demo plans
      </button>
      {hasDemo ? (
        <button type="button" onClick={() => void run("clear")} disabled={busy} className={buttonStyles.ghost}>
          <Trash2 className="h-4 w-4" />
          Remove demo data
        </button>
      ) : null}
      {message ? <span className="text-xs text-zinc-400">{message}</span> : null}
    </div>
  );
}
