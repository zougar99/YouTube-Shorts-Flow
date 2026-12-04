"use client";

import {
  Download,
  Lightbulb,
  Loader2,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  IDEA_CATEGORIES,
  IDEA_IMPACTS,
  IDEA_STATUSES,
  ideaPrompt,
  ideasToMarkdown,
} from "@/lib/ideas";
import type {
  BacklogItem,
  Idea,
  IdeaCategory,
  IdeaImpact,
  IdeaMix,
  IdeaStatus,
} from "@/lib/types";
import { Badge, buttonStyles, Card, CardHeader, EmptyState, inputStyles, labelStyles, type Tone } from "./ui";

interface IdeasBoardProps {
  initialIdeas: Idea[];
  backlog: BacklogItem[];
  aiConfigured: boolean;
}

const IMPACT_TONES: Record<IdeaImpact, Tone> = {
  high: "ok",
  medium: "info",
  low: "neutral",
};

const IMPACT_RANK: Record<IdeaImpact, number> = { high: 3, medium: 2, low: 1 };
const EFFORT_RANK: Record<BacklogItem["effort"], number> = { S: 1, M: 2, L: 3 };

function categoryLabel(id: IdeaCategory): string {
  return IDEA_CATEGORIES.find((category) => category.id === id)?.label ?? id;
}

export function IdeasBoard({ initialIdeas, backlog, aiConfigured }: IdeasBoardProps) {
  const [ideas, setIdeas] = useState<Idea[]>(initialIdeas);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [category, setCategory] = useState<IdeaCategory>("content");
  const [impact, setImpact] = useState<IdeaImpact>("medium");
  const [filter, setFilter] = useState<"all" | IdeaStatus>("all");
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"all" | IdeaCategory>("all");
  const [showShipped, setShowShipped] = useState(false);

  const call = async <T,>(key: string, url: string, init: RequestInit): Promise<T> => {
    setBusy(key);
    setMessage(null);
    try {
      const response = await fetch(url, init);
      const data = (await response.json().catch(() => ({}))) as T & { error?: string };
      if (!response.ok) throw new Error(data.error ?? `Request failed (${response.status})`);
      return data;
    } finally {
      setBusy(null);
    }
  };

  const replaceIdea = (idea: Idea) => {
    setIdeas((current) => current.map((candidate) => (candidate.id === idea.id ? idea : candidate)));
  };

  const addIdea = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim() || busy) return;
    try {
      const data = await call<{ idea: Idea }>("add", "/api/ideas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, notes, category, impact }),
      });
      setIdeas((current) => [data.idea, ...current]);
      setTitle("");
      setNotes("");
      setFilter("all");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not add the idea");
    }
  };

  const addFromBacklog = async (item: BacklogItem) => {
    try {
      const data = await call<{ idea: Idea }>(`backlog:${item.id}`, "/api/ideas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ backlogId: item.id }),
      });
      setIdeas((current) => [data.idea, ...current]);
      setFilter("all");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not add the suggestion");
    }
  };

  const update = async (id: string, patch: Record<string, unknown>) => {
    try {
      const data = await call<{ idea: Idea }>(`update:${id}`, `/api/ideas/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      replaceIdea(data.idea);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update the idea");
    }
  };

  const remove = async (idea: Idea) => {
    if (!window.confirm(`Delete "${idea.title}"?`)) return;
    try {
      await call(`delete:${idea.id}`, `/api/ideas/${idea.id}`, { method: "DELETE" });
      setIdeas((current) => current.filter((candidate) => candidate.id !== idea.id));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not delete the idea");
    }
  };

  const mix = async (idea: Idea) => {
    try {
      const data = await call<{ idea: Idea; mode: string; note?: string }>(
        `mix:${idea.id}`,
        `/api/ideas/${idea.id}/mix`,
        { method: "POST" },
      );
      if (data.idea) replaceIdea(data.idea);
      if (data.note) setMessage(data.note);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not mix the idea");
    }
  };

  const mixAll = async () => {
    const pending = ideas.filter((idea) => idea.status === "inbox" && idea.mixes.length === 0);
    if (pending.length === 0) return;
    setBusy("mix-all");
    setMessage(null);
    let notes: string | null = null;
    try {
      for (const idea of pending) {
        const response = await fetch(`/api/ideas/${idea.id}/mix`, { method: "POST" });
        const data = (await response.json().catch(() => ({}))) as {
          idea?: Idea;
          note?: string;
          error?: string;
        };
        if (response.ok && data.idea) replaceIdea(data.idea);
        else if (data.error) notes = data.error;
      }
    } finally {
      setBusy(null);
      if (notes) setMessage(notes);
    }
  };

  /** Turns a suggestion into an idea of its own and removes it from the parent. */
  const keepMix = async (idea: Idea, mix: IdeaMix) => {
    try {
      const data = await call<{ idea: Idea }>(`keep:${mix.id}`, "/api/ideas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: mix.title,
          notes: mix.rationale,
          category: idea.category,
          impact: idea.impact,
        }),
      });
      setIdeas((current) => [data.idea, ...current]);
      await update(idea.id, { removeMixId: mix.id });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not keep the suggestion");
    }
  };

  const counts = useMemo(() => {
    const result: Record<string, number> = { all: ideas.length };
    for (const status of IDEA_STATUSES) {
      result[status.id] = ideas.filter((idea) => idea.status === status.id).length;
    }
    return result;
  }, [ideas]);

  /** Open suggestions first (best impact, smallest effort), then what is already in the app. */
  const suggestions = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return backlog
      .filter((item) => showShipped || !item.shipped)
      .filter((item) => categoryFilter === "all" || item.category === categoryFilter)
      .filter(
        (item) =>
          !needle ||
          `${item.title} ${item.description} ${item.keywords.join(" ")}`.toLowerCase().includes(needle),
      )
      .sort(
        (a, b) =>
          Number(Boolean(a.shipped)) - Number(Boolean(b.shipped)) ||
          IMPACT_RANK[b.impact] - IMPACT_RANK[a.impact] ||
          EFFORT_RANK[a.effort] - EFFORT_RANK[b.effort] ||
          a.title.localeCompare(b.title),
      );
  }, [backlog, query, categoryFilter, showShipped]);
  const shippedCount = useMemo(() => backlog.filter((item) => item.shipped).length, [backlog]);

  const exportIdeas = () => {
    const today = new Date().toISOString();
    const blob = new Blob([ideasToMarkdown(ideas, today)], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `maqass-ideas-${today.slice(0, 10)}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const visible = filter === "all" ? ideas : ideas.filter((idea) => idea.status === filter);
  const addedBacklog = new Set(
    ideas.map((idea) => idea.backlogId).filter((id): id is string => Boolean(id)),
  );
  const pendingMix = ideas.filter((idea) => idea.status === "inbox" && idea.mixes.length === 0).length;

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        <Card>
          <CardHeader
            title="New idea"
            description="Write what you want to change or add, in your own words. The app mixes it with its own suggestions."
          />
          <form className="space-y-4 p-4" onSubmit={(event) => void addIdea(event)}>
            <div>
              <label className={labelStyles} htmlFor="idea-title">
                Idea
              </label>
              <input
                id="idea-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={140}
                placeholder="Add a button that publishes the best clip of the week…"
                className={inputStyles}
              />
            </div>
            <div>
              <label className={labelStyles} htmlFor="idea-notes">
                Details (optional)
              </label>
              <textarea
                id="idea-notes"
                rows={3}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={3000}
                placeholder="What should it do, and why?"
                className={inputStyles}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelStyles} htmlFor="idea-category">
                  Category
                </label>
                <select
                  id="idea-category"
                  value={category}
                  onChange={(event) => setCategory(event.target.value as IdeaCategory)}
                  className={inputStyles}
                >
                  {IDEA_CATEGORIES.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelStyles} htmlFor="idea-impact">
                  Impact
                </label>
                <select
                  id="idea-impact"
                  value={impact}
                  onChange={(event) => setImpact(event.target.value as IdeaImpact)}
                  className={inputStyles}
                >
                  {IDEA_IMPACTS.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <button
              type="submit"
              disabled={busy !== null || !title.trim()}
              className={buttonStyles.primary}
            >
              {busy === "add" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Add idea
            </button>
          </form>
        </Card>

        <Card>
          <CardHeader
            title="My ideas"
            description="Mix an idea with the suggestions, keep what you like, then start it in the Dev Agent."
            action={
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={exportIdeas}
                  disabled={ideas.length === 0}
                  className={buttonStyles.small}
                >
                  <Download className="h-3.5 w-3.5" />
                  Export
                </button>
                {pendingMix > 0 ? (
                  <button
                    type="button"
                    onClick={() => void mixAll()}
                    disabled={busy !== null}
                    className={buttonStyles.small}
                  >
                    {busy === "mix-all" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    Mix all ({pendingMix})
                  </button>
                ) : null}
              </div>
            }
          />

          <div className="flex flex-wrap gap-1.5 border-b border-line px-4 py-3">
            {(["all", ...IDEA_STATUSES.map((status) => status.id)] as const).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                  filter === id
                    ? "border-brand bg-brand/10 text-brand-soft"
                    : "border-line text-muted hover:text-fg"
                }`}
              >
                {id === "all" ? "All" : IDEA_STATUSES.find((status) => status.id === id)?.label}{" "}
                <span className="opacity-70">{counts[id] ?? 0}</span>
              </button>
            ))}
          </div>

          {message ? (
            <p className="mx-4 mt-4 rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-xs text-warn-soft">
              {message}
            </p>
          ) : null}

          {visible.length === 0 ? (
            <EmptyState
              icon={<Lightbulb className="h-8 w-8" />}
              title={filter === "all" ? "No ideas yet" : "Nothing here"}
              description={
                filter === "all"
                  ? "Write your first idea above, or pick one of the suggestions on the right."
                  : "Change the filter to see the other ideas."
              }
            />
          ) : (
            <ul className="space-y-3 p-4">
              {visible.map((idea) => (
                <li key={idea.id} className="rounded-lg border border-line p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-fg">{idea.title}</h3>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        <Badge tone="neutral">{categoryLabel(idea.category)}</Badge>
                        <Badge tone={IMPACT_TONES[idea.impact]}>{idea.impact} impact</Badge>
                        {idea.source === "backlog" ? <Badge tone="info">suggestion</Badge> : null}
                        {idea.mixes.length > 0 ? (
                          <Badge tone="brand">{idea.mixes.length} mixed</Badge>
                        ) : null}
                      </div>
                    </div>
                    <select
                      aria-label="Status"
                      value={idea.status}
                      onChange={(event) => void update(idea.id, { status: event.target.value })}
                      className={`${inputStyles} sm:w-40`}
                    >
                      {IDEA_STATUSES.map((status) => (
                        <option key={status.id} value={status.id}>
                          {status.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {idea.notes ? (
                    <p className="mt-2 whitespace-pre-line text-sm text-fg-soft">{idea.notes}</p>
                  ) : null}

                  {idea.mixes.length > 0 ? (
                    <div className="mt-3 space-y-2">
                      <p className="text-xs font-medium text-muted">Mixed with</p>
                      {idea.mixes.map((mix) => (
                        <div key={mix.id} className="rounded-lg border border-line bg-bg p-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-medium text-fg">{mix.title}</p>
                            <Badge tone={mix.source === "ai" ? "brand" : "neutral"}>
                              {mix.source === "ai" ? "AI" : "suggestion"}
                            </Badge>
                          </div>
                          {mix.rationale ? (
                            <p className="mt-1 text-xs text-muted">{mix.rationale}</p>
                          ) : null}
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => void keepMix(idea, mix)}
                              disabled={busy !== null}
                              className={buttonStyles.small}
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Keep as idea
                            </button>
                            <button
                              type="button"
                              onClick={() => void update(idea.id, { removeMixId: mix.id })}
                              disabled={busy !== null}
                              className={buttonStyles.small}
                            >
                              <X className="h-3.5 w-3.5" />
                              Dismiss
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void mix(idea)}
                      disabled={busy !== null}
                      className={buttonStyles.primary}
                    >
                      {busy === `mix:${idea.id}` ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Sparkles className="h-4 w-4" />
                      )}
                      {idea.mixes.length > 0 ? "Mix again" : "Mix with suggestions"}
                    </button>
                    <Link
                      href={`/dev?prompt=${encodeURIComponent(ideaPrompt(idea))}`}
                      className={buttonStyles.secondary}
                    >
                      <Play className="h-4 w-4" />
                      Start in Dev Agent
                    </Link>
                    <button
                      type="button"
                      onClick={() => void remove(idea)}
                      disabled={busy !== null}
                      className={`${buttonStyles.small} ml-auto text-danger-soft`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="space-y-6 xl:sticky xl:top-4 xl:max-h-[calc(100vh-2rem)] xl:overflow-y-auto">
        <Card>
          <CardHeader
            title="Suggestions"
            description={`${backlog.length - shippedCount} ideas that come with the app and are not built yet. Add the ones you like, then mix them with yours.`}
          />
          <div className="space-y-2.5 border-b border-line px-4 py-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search suggestions…"
                aria-label="Search suggestions"
                className={`${inputStyles} pl-8`}
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(["all", ...IDEA_CATEGORIES.map((item) => item.id)] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setCategoryFilter(id)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                    categoryFilter === id
                      ? "border-brand bg-brand/10 text-brand-soft"
                      : "border-line text-muted hover:text-fg"
                  }`}
                >
                  {id === "all" ? "All" : categoryLabel(id)}
                </button>
              ))}
            </div>
            {shippedCount > 0 ? (
              <label className="flex items-center gap-2 text-xs text-muted">
                <input
                  type="checkbox"
                  checked={showShipped}
                  onChange={(event) => setShowShipped(event.target.checked)}
                  className="h-3.5 w-3.5 accent-brand"
                />
                Show the {shippedCount} that are already in the app
              </label>
            ) : null}
          </div>
          {suggestions.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted">
              No suggestion matches this search.
            </p>
          ) : null}
          <ul className="divide-y divide-line">
            {suggestions.map((item) => {
              const added = addedBacklog.has(item.id);
              return (
                <li key={item.id} className={`px-4 py-3 ${item.shipped ? "opacity-75" : ""}`}>
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-fg">{item.title}</p>
                    {item.shipped ? (
                      <Badge tone="ok">In the app</Badge>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void addFromBacklog(item)}
                        disabled={added || busy !== null}
                        className={buttonStyles.small}
                      >
                        {added ? "Added" : <Plus className="h-3.5 w-3.5" />}
                        {added ? null : "Add"}
                      </button>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-muted">{item.description}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <Badge tone="neutral">{categoryLabel(item.category)}</Badge>
                    <Badge tone={IMPACT_TONES[item.impact]}>{item.impact} impact</Badge>
                    <Badge tone="neutral">effort {item.effort}</Badge>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card className="p-4">
          <p className="text-sm font-medium text-fg">How the mixer works</p>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            {aiConfigured
              ? "An AI provider is connected: each mix is written by the model from your idea and the suggestions above."
              : "No AI provider is connected: the app picks the closest suggestions by keyword. Connect a provider in Settings → AI for richer mixes."}
          </p>
        </Card>
      </div>
    </div>
  );
}
