"use client";

import { CheckCircle2, RefreshCw, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import type { ToolsStatus } from "@/lib/types";
import { buttonStyles, Card, CardHeader } from "./ui";

function ToolRow({ name, info }: { name: string; info: ToolsStatus["ytdlp"] }) {
  return (
    <div className="flex items-start gap-3 px-4 py-3">
      {info.available ? (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
      ) : (
        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
      )}
      <div className="min-w-0">
        <p className="text-sm font-medium text-zinc-100">
          {name}{" "}
          <span className="font-normal text-zinc-400">
            {info.available ? `· ${info.label}` : "· not found"}
          </span>
        </p>
        <p className="mt-0.5 break-words text-xs text-zinc-500">
          {info.available ? info.version : info.error}
        </p>
      </div>
    </div>
  );
}

export function ToolsCard() {
  const [tools, setTools] = useState<ToolsStatus | null>(null);
  const [loading, setLoading] = useState(true);

  const recheck = async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/tools?refresh=1");
      if (response.ok) {
        const data = (await response.json()) as { tools: ToolsStatus };
        setTools(data.tools);
      }
    } catch {
      // Keep the previous state.
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch("/api/tools")
      .then((response) => (response.ok ? (response.json() as Promise<{ tools: ToolsStatus }>) : null))
      .then((data) => {
        if (active && data) setTools(data.tools);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <Card>
      <CardHeader
        title="Pipeline tools"
        description="yt-dlp downloads the source, ffmpeg cuts and encodes the clip"
        action={
          <button
            type="button"
            onClick={() => void recheck()}
            disabled={loading}
            className={buttonStyles.small}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Re-check
          </button>
        }
      />
      {tools ? (
        <div className="divide-y divide-zinc-800">
          <ToolRow name="yt-dlp" info={tools.ytdlp} />
          <ToolRow name="ffmpeg" info={tools.ffmpeg} />
          {tools.ffmpeg.available ? (
            <p className="px-4 py-2 text-xs text-zinc-500">
              Burned-in captions: {tools.ffmpegDrawtext ? "supported" : "not available in this build"}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="px-4 py-6 text-sm text-zinc-400">Checking installed tools…</p>
      )}
    </Card>
  );
}
