"use client";

import {
  Loader2,
  MessageSquare,
  Scissors,
  Send,
  Sparkles,
  Wand2,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { formatDuration, parseTimecode } from "@/lib/format";
import type { AiChatMessage, AiClipSuggestion, AiMetadata, VideoSummary } from "@/lib/types";
import { Badge, buttonStyles, Card, CardHeader, inputStyles, labelStyles } from "./ui";

type Tab = "metadata" | "clips" | "chat";

interface AiStudioProps {
  videos: VideoSummary[];
  channelTitle?: string;
  configured: boolean;
  providerName?: string;
  languages: string[];
}

const SUGGESTED_QUESTIONS = [
  "Which of my videos should I cut into Shorts first, and why?",
  "What do my best-performing videos have in common?",
  "Is my posting schedule consistent with my best days?",
  "Suggest 3 Short ideas based on my top videos.",
];

function studioHref(values: {
  videoId: string;
  title?: string;
  description?: string;
  tags?: string[];
  caption?: string;
  startSec?: number;
  endSec?: number;
}): string {
  const query = new URLSearchParams({ videoId: values.videoId });
  if (values.title) query.set("title", values.title);
  if (values.description) query.set("description", values.description);
  if (values.tags && values.tags.length > 0) query.set("tags", values.tags.join(" "));
  if (values.caption) query.set("caption", values.caption);
  if (values.startSec !== undefined) query.set("start", String(Math.round(values.startSec)));
  if (values.endSec !== undefined) query.set("end", String(Math.round(values.endSec)));
  return `/studio?${query.toString()}`;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? `Request failed (${response.status})`);
  return data;
}

/** Very small markdown renderer: bullets, numbered lists and **bold**. */
function Markdown({ text }: { text: string }) {
  const lines = text.split("\n");
  const blocks: React.ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;

  const inline = (value: string): React.ReactNode =>
    value.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, index) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return <strong key={index}>{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith("`") && part.endsWith("`")) {
        return (
          <code key={index} className="rounded bg-elevated px-1 font-mono text-[11px]">
            {part.slice(1, -1)}
          </code>
        );
      }
      return part;
    });

  const flush = (key: number) => {
    if (!list) return;
    const items = list.items.map((item, index) => <li key={index}>{inline(item)}</li>);
    blocks.push(
      list.ordered ? (
        <ol key={key} className="list-decimal space-y-1 pl-5">
          {items}
        </ol>
      ) : (
        <ul key={key} className="list-disc space-y-1 pl-5">
          {items}
        </ul>
      ),
    );
    list = null;
  };

  lines.forEach((raw, index) => {
    const line = raw.trim();
    const bullet = /^[-*]\s+(.*)$/.exec(line);
    const numbered = /^\d+[.)]\s+(.*)$/.exec(line);
    if (bullet || numbered) {
      const ordered = Boolean(numbered);
      if (!list || list.ordered !== ordered) {
        flush(index);
        list = { ordered, items: [] };
      }
      list.items.push((bullet ?? numbered)?.[1] ?? "");
      return;
    }
    flush(index);
    if (line) blocks.push(<p key={index}>{inline(line)}</p>);
  });
  flush(lines.length);

  return <div className="space-y-2 text-sm leading-relaxed text-fg-soft">{blocks}</div>;
}

export function AiStudio({
  videos,
  channelTitle,
  configured,
  providerName,
  languages,
}: AiStudioProps) {
  const longForm = useMemo(
    () => videos.filter((video) => !video.isShort),
    [videos],
  );
  const source = longForm.length > 0 ? longForm : videos;

  const [tab, setTab] = useState<Tab>("metadata");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [language, setLanguage] = useState(languages[0] ?? "English");

  // Titles & description
  const [metaVideoId, setMetaVideoId] = useState(source[0]?.id ?? "");
  const [start, setStart] = useState("0:00");
  const [end, setEnd] = useState("0:45");
  const [metadata, setMetadata] = useState<AiMetadata | null>(null);
  const [titleIndex, setTitleIndex] = useState(0);

  // Clip ideas
  const [clipVideoId, setClipVideoId] = useState(source[0]?.id ?? "");
  const [count, setCount] = useState(5);
  const [transcript, setTranscript] = useState("");
  const [clips, setClips] = useState<AiClipSuggestion[] | null>(null);

  // Analyst chat
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [question, setQuestion] = useState("");

  const metaVideo = source.find((video) => video.id === metaVideoId);
  const clipVideo = source.find((video) => video.id === clipVideoId);

  const generateMetadata = async () => {
    if (!metaVideo) return;
    setBusy(true);
    setError(null);
    try {
      const startSec = parseTimecode(start) ?? 0;
      const endSec = Math.max(startSec + 1, parseTimecode(end) ?? startSec + 45);
      const data = await postJson<{ result: AiMetadata }>("/api/ai/generate", {
        task: "metadata",
        input: {
          title: metaVideo.title,
          description: metaVideo.description,
          durationSec: metaVideo.durationSec,
          startSec,
          endSec,
          language,
        },
      });
      setMetadata(data.result);
      setTitleIndex(0);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Generation failed");
    } finally {
      setBusy(false);
    }
  };

  const generateClips = async () => {
    if (!clipVideo) return;
    setBusy(true);
    setError(null);
    try {
      const data = await postJson<{ result: AiClipSuggestion[] }>("/api/ai/generate", {
        task: "clips",
        input: {
          title: clipVideo.title,
          description: clipVideo.description,
          durationSec: clipVideo.durationSec,
          count,
          language,
          transcript: transcript.trim() || undefined,
        },
      });
      setClips(data.result);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Generation failed");
    } finally {
      setBusy(false);
    }
  };

  const ask = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    const history = [...messages, { role: "user" as const, content: trimmed }];
    setMessages(history);
    setQuestion("");
    setBusy(true);
    setError(null);
    try {
      const data = await postJson<{ reply: string }>("/api/ai/chat", { messages: history });
      setMessages([...history, { role: "assistant", content: data.reply }]);
    } catch (caught) {
      setMessages(history);
      setError(caught instanceof Error ? caught.message : "The analyst could not answer");
    } finally {
      setBusy(false);
    }
  };

  const tabs: { id: Tab; label: string; icon: typeof Wand2 }[] = [
    { id: "metadata", label: "Titles & description", icon: Wand2 },
    { id: "clips", label: "Clip ideas", icon: Scissors },
    { id: "chat", label: "Channel analyst", icon: MessageSquare },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        {tabs.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setError(null);
              }}
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition ${
                tab === item.id
                  ? "border-brand bg-brand/10 text-brand-soft"
                  : "border-line bg-surface text-muted hover:text-fg"
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
        <span className="ml-auto text-xs text-subtle">
          {configured ? `Provider: ${providerName ?? "configured"}` : "No provider configured"}
        </span>
      </div>

      {error ? (
        <p className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger-soft">
          {error}
        </p>
      ) : null}

      {tab === "metadata" ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
          <Card>
            <CardHeader title="Source" description="The clip the metadata is written for." />
            <div className="space-y-4 p-4">
              <div>
                <label className={labelStyles} htmlFor="ai-meta-video">
                  Video {channelTitle ? `(${channelTitle})` : ""}
                </label>
                <select
                  id="ai-meta-video"
                  value={metaVideoId}
                  onChange={(event) => {
                    setMetaVideoId(event.target.value);
                    setMetadata(null);
                  }}
                  className={inputStyles}
                >
                  {source.map((video) => (
                    <option key={video.id} value={video.id}>
                      {video.title} ({formatDuration(video.durationSec)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelStyles} htmlFor="ai-meta-start">
                    Start (m:ss)
                  </label>
                  <input
                    id="ai-meta-start"
                    value={start}
                    onChange={(event) => setStart(event.target.value)}
                    className={`${inputStyles} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelStyles} htmlFor="ai-meta-end">
                    End (m:ss)
                  </label>
                  <input
                    id="ai-meta-end"
                    value={end}
                    onChange={(event) => setEnd(event.target.value)}
                    className={`${inputStyles} font-mono`}
                  />
                </div>
              </div>
              <div>
                <label className={labelStyles} htmlFor="ai-meta-language">
                  Language
                </label>
                <select
                  id="ai-meta-language"
                  value={language}
                  onChange={(event) => setLanguage(event.target.value)}
                  className={inputStyles}
                >
                  {languages.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => void generateMetadata()}
                disabled={busy || !configured || !metaVideo}
                className={buttonStyles.primary}
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                Generate
              </button>
              {!configured ? (
                <p className="text-xs text-muted">
                  Add a provider in Settings → AI to generate anything.
                </p>
              ) : null}
            </div>
          </Card>

          <Card>
            <CardHeader title="Result" description="Pick a title, then open it in the Studio." />
            <div className="space-y-4 p-4">
              {!metadata ? (
                <p className="text-sm text-muted">Nothing generated yet.</p>
              ) : (
                <>
                  <ul className="space-y-1.5">
                    {metadata.titles.map((title, index) => (
                      <li key={title}>
                        <button
                          type="button"
                          onClick={() => setTitleIndex(index)}
                          className={`w-full rounded-lg border px-3 py-2 text-left text-sm transition ${
                            index === titleIndex
                              ? "border-brand bg-brand/10 text-fg"
                              : "border-line text-fg-soft hover:bg-elevated"
                          }`}
                        >
                          {title}
                        </button>
                      </li>
                    ))}
                  </ul>
                  {metadata.description ? (
                    <div>
                      <p className="mb-1 text-xs font-medium text-muted">Description</p>
                      <p className="whitespace-pre-line rounded-lg border border-line bg-bg p-3 text-sm text-fg-soft">
                        {metadata.description}
                      </p>
                    </div>
                  ) : null}
                  <div className="flex flex-wrap gap-1.5">
                    {metadata.tags.map((tag) => (
                      <Badge key={tag} tone="neutral">
                        #{tag}
                      </Badge>
                    ))}
                    {metadata.caption ? <Badge tone="brand">caption: {metadata.caption}</Badge> : null}
                  </div>
                  <Link
                    href={studioHref({
                      videoId: metaVideoId,
                      title: metadata.titles[titleIndex] ?? metadata.titles[0],
                      description: metadata.description,
                      tags: metadata.tags,
                      caption: metadata.caption,
                      startSec: parseTimecode(start) ?? 0,
                      endSec: parseTimecode(end) ?? undefined,
                    })}
                    className={buttonStyles.secondary}
                  >
                    <Scissors className="h-4 w-4" />
                    Open in the Studio
                  </Link>
                </>
              )}
            </div>
          </Card>
        </div>
      ) : null}

      {tab === "clips" ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
          <Card>
            <CardHeader
              title="Source"
              description="Moments that could work as standalone Shorts."
            />
            <div className="space-y-4 p-4">
              <div>
                <label className={labelStyles} htmlFor="ai-clip-video">
                  Video
                </label>
                <select
                  id="ai-clip-video"
                  value={clipVideoId}
                  onChange={(event) => {
                    setClipVideoId(event.target.value);
                    setClips(null);
                  }}
                  className={inputStyles}
                >
                  {source.map((video) => (
                    <option key={video.id} value={video.id}>
                      {video.title} ({formatDuration(video.durationSec)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelStyles} htmlFor="ai-clip-count">
                    Number of ideas
                  </label>
                  <input
                    id="ai-clip-count"
                    type="number"
                    min={1}
                    max={10}
                    value={count}
                    onChange={(event) => setCount(Number(event.target.value) || 5)}
                    className={inputStyles}
                  />
                </div>
                <div>
                  <label className={labelStyles} htmlFor="ai-clip-language">
                    Language
                  </label>
                  <select
                    id="ai-clip-language"
                    value={language}
                    onChange={(event) => setLanguage(event.target.value)}
                    className={inputStyles}
                  >
                    {languages.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className={labelStyles} htmlFor="ai-clip-transcript">
                  Transcript or notes with timestamps (optional)
                </label>
                <textarea
                  id="ai-clip-transcript"
                  rows={5}
                  value={transcript}
                  onChange={(event) => setTranscript(event.target.value)}
                  placeholder={"0:12 why most edits are too slow\n1:05 the 30-second rule…"}
                  className={inputStyles}
                />
                <p className="mt-1 text-xs text-subtle">
                  Without a transcript the timings are estimates based on the title and description.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void generateClips()}
                disabled={busy || !configured || !clipVideo}
                className={buttonStyles.primary}
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                Suggest clips
              </button>
            </div>
          </Card>

          <Card>
            <CardHeader title="Suggestions" description="Open one in the Studio to fine-tune it." />
            <div className="p-4">
              {!clips ? (
                <p className="text-sm text-muted">Nothing suggested yet.</p>
              ) : (
                <ul className="space-y-3">
                  {clips.map((clip) => (
                    <li key={`${clip.startSec}-${clip.endSec}`} className="rounded-lg border border-line p-3">
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-sm font-medium text-fg">{clip.title}</p>
                        <span className="shrink-0 rounded bg-elevated px-1.5 py-0.5 font-mono text-[11px] text-muted">
                          {formatDuration(clip.startSec)} → {formatDuration(clip.endSec)}
                        </span>
                      </div>
                      {clip.reason ? <p className="mt-1 text-xs text-muted">{clip.reason}</p> : null}
                      <Link
                        href={studioHref({
                          videoId: clipVideoId,
                          title: clip.title,
                          startSec: clip.startSec,
                          endSec: clip.endSec,
                        })}
                        className={`${buttonStyles.small} mt-2`}
                      >
                        <Scissors className="h-3.5 w-3.5" />
                        Use in the Studio
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </div>
      ) : null}

      {tab === "chat" ? (
        <Card>
          <CardHeader
            title="Channel analyst"
            description="Ask about your videos, your Shorts pipeline and your schedule. It only sees the data shown in the app."
            action={
              messages.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setMessages([])}
                  className={buttonStyles.small}
                >
                  Clear
                </button>
              ) : null
            }
          />
          <div className="space-y-4 p-4">
            {messages.length === 0 ? (
              <div className="flex flex-wrap gap-2">
                {SUGGESTED_QUESTIONS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    disabled={!configured || busy}
                    onClick={() => void ask(item)}
                    className="rounded-full border border-line px-3 py-1.5 text-left text-xs text-fg-soft transition hover:bg-elevated disabled:opacity-50"
                  >
                    {item}
                  </button>
                ))}
              </div>
            ) : (
              <div className="max-h-[55vh] space-y-3 overflow-y-auto pr-1">
                {messages.map((message, index) => (
                  <div
                    key={index}
                    className={`rounded-xl px-3 py-2 ${
                      message.role === "user"
                        ? "ml-auto max-w-[85%] bg-brand/10 text-sm text-fg"
                        : "max-w-[95%] border border-line bg-bg"
                    }`}
                  >
                    {message.role === "user" ? message.content : <Markdown text={message.content} />}
                  </div>
                ))}
                {busy ? (
                  <p className="flex items-center gap-2 text-xs text-muted">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Thinking…
                  </p>
                ) : null}
              </div>
            )}

            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void ask(question);
              }}
            >
              <input
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder={configured ? "Ask a question…" : "Configure a provider first"}
                disabled={!configured || busy}
                className={inputStyles}
              />
              <button
                type="submit"
                disabled={!configured || busy || !question.trim()}
                className={buttonStyles.primary}
              >
                <Send className="h-4 w-4" />
                Send
              </button>
            </form>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
