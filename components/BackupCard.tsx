"use client";

import { Download, Loader2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { buttonStyles, Card, CardHeader } from "./ui";

/** Export and restore of plans, ideas and settings (JSON file). */
export function BackupCard() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const restore = async (file: File) => {
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      let bundle: unknown;
      try {
        bundle = JSON.parse(await file.text());
      } catch {
        throw new Error("This file is not valid JSON.");
      }
      const response = await fetch("/api/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bundle),
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        imported?: { plans: number; ideas: number };
        settings?: boolean;
        error?: string;
      };
      if (!response.ok || !data.imported) {
        throw new Error(data.error ?? `Restore failed (${response.status})`);
      }
      setMessage(
        `Restored ${data.imported.plans} plan${data.imported.plans === 1 ? "" : "s"}, ` +
          `${data.imported.ideas} idea${data.imported.ideas === 1 ? "" : "s"}` +
          `${data.settings ? " and the settings" : ""}.`,
      );
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not restore the backup.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <Card>
      <CardHeader
        title="Backup"
        description="Export your plans, ideas and settings as a JSON file, and restore them later."
      />
      <div className="space-y-3 p-4">
        <div className="flex flex-wrap gap-2">
          <a href="/api/backup" download className={buttonStyles.secondary}>
            <Download className="h-4 w-4" />
            Download backup
          </a>
          <input
            ref={inputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void restore(file);
            }}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            className={buttonStyles.secondary}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            Restore from a file
          </button>
        </div>
        <p className="text-xs text-subtle">
          Restoring merges by id: items with the same id are replaced, the others are kept. OAuth
          tokens and AI keys are never included.
        </p>
        {message ? <p className="text-xs text-ok-soft">{message}</p> : null}
        {error ? <p className="text-xs text-danger-soft">{error}</p> : null}
      </div>
    </Card>
  );
}
