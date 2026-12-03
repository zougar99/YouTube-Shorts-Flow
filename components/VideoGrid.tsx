"use client";

import { Flame, Scissors, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { formatCount, formatDate, formatDuration } from "@/lib/format";
import type { VideoSummary } from "@/lib/types";
import { buttonStyles, EmptyState } from "./ui";

type SortKey = "trend" | "recent" | "views";
type FilterKey = "long" | "short" | "all";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "trend", label: "Trending" },
  { key: "recent", label: "Most recent" },
  { key: "views", label: "Most viewed" },
];

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "long", label: "Long-form" },
  { key: "short", label: "Shorts" },
  { key: "all", label: "All" },
];

export function VideoGrid({ videos, timeZone }: { videos: VideoSummary[]; timeZone: string }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("trend");
  const [filter, setFilter] = useState<FilterKey>("long");

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return videos
      .filter((video) => {
        if (filter === "all") return true;
        return filter === "short" ? video.isShort : !video.isShort;
      })
      .filter((video) => !needle || video.title.toLowerCase().includes(needle))
      .sort((a, b) => {
        if (sort === "views") return b.views - a.views;
        if (sort === "recent") return b.publishedAt.localeCompare(a.publishedAt);
        return b.viewsPerDay - a.viewsPerDay;
      });
  }, [videos, query, sort, filter]);

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search titles…"
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900 py-2 pl-9 pr-3 text-sm text-zinc-100 outline-none placeholder:text-zinc-500 focus:border-zinc-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-zinc-800 bg-zinc-900 p-0.5">
            {FILTERS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilter(item.key)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  filter === item.key ? "bg-zinc-800 text-zinc-100" : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="flex rounded-lg border border-zinc-800 bg-zinc-900 p-0.5">
            {SORTS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setSort(item.key)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  sort === item.key ? "bg-zinc-800 text-zinc-100" : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No videos match"
          description="Try another filter or search term."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((video) => (
            <article
              key={video.id}
              className="flex flex-col overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/50"
            >
              <div className="relative aspect-video bg-zinc-800">
                {video.thumbnail ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={video.thumbnail}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                ) : null}
                <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 font-mono text-xs text-zinc-100">
                  {formatDuration(video.durationSec)}
                </span>
                <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded bg-black/70 px-1.5 py-0.5 text-[11px] text-amber-300">
                  <Flame className="h-3 w-3" />
                  {formatCount(video.viewsPerDay)}/day
                </span>
              </div>
              <div className="flex flex-1 flex-col p-3">
                <h3 className="line-clamp-2 text-sm font-medium text-zinc-100">{video.title}</h3>
                <p className="mt-1 text-xs text-zinc-400">
                  {formatCount(video.views)} views · {formatCount(video.likes)} likes ·{" "}
                  {formatDate(video.publishedAt, timeZone)}
                </p>
                <div className="mt-3 flex items-center gap-2 pt-1">
                  <Link
                    href={`/studio?videoId=${encodeURIComponent(video.id)}`}
                    className={buttonStyles.secondary}
                  >
                    <Scissors className="h-4 w-4" />
                    Create clip
                  </Link>
                  <a
                    href={video.url}
                    target="_blank"
                    rel="noreferrer"
                    className="ml-auto text-xs text-zinc-400 hover:text-zinc-200"
                  >
                    Watch
                  </a>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
