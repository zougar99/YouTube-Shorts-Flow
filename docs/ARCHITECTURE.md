# Architecture

Shorts Flow is a **single-process, self-hosted** Next.js application. It turns moments of your
own long-form videos into vertical YouTube Shorts: it downloads the source, cuts a 9:16 clip,
optionally burns a caption, and uploads it through the official YouTube Data API.

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                         Next.js 16 (App Router)                              │
│                                                                              │
│  Pages (Server Components)            API Route Handlers                     │
│  /  /channel  /studio  /queue         /api/status  /api/plans  /api/settings │
│  /calendar  /analytics  /settings     /api/plans/[id]/run  /api/scheduler/run│
│  /ai  /dev                            /api/ai/*  /api/agent  /api/mcp        │
│                                                                              │
│  instrumentation.ts ──► scheduler.ts ──► pipeline.ts ──► tools.ts            │
│        (server boot)     (1 min tick)    (jobs)     (yt-dlp, ffmpeg, libass) │
│                                               │                              │
│                                               └──► youtube.ts ──► YouTube    │
│                                                     (OAuth2 / API key)       │
│                                                                              │
│  ai.ts ──► any LLM provider        mcp.ts ──► coding agents (read-only)      │
│  agent.ts ──► Claude Code / Codex / OpenCode (CLI, ENABLE_DEV_AGENT)         │
│                                                                              │
│  store.ts ──► .data/ (tokens, settings, plans, activity, ai, agent-runs)     │
└──────────────────────────────────────────────────────────────────────────────┘
```

## Design decisions

| Decision | Why |
| --- | --- |
| **File-based store** (`.data/*.json`) instead of PostgreSQL/Redis | Zero infrastructure: `npm install && npm run dev`. Data is tiny (a few hundred plans). Writes are serialized per file with an in-process mutex and are atomic (temp file + rename). |
| **In-process scheduler** instead of BullMQ | No Redis to run. `instrumentation.ts` starts a 60 s timer when the server boots. A tick can also be triggered manually (`POST /api/scheduler/run`). |
| **Background jobs inside the Node process** | Downloads and uploads can take minutes; route handlers return `202` immediately and the UI polls `GET /api/plans`. Progress is persisted on the plan. |
| **System binaries** for yt-dlp / ffmpeg | They are the right tools for the job and are easy to install everywhere. The app only detects them (`tools.ts`) and never bundles them. |
| **Server Components for reads, Route Handlers for writes** | Pages read the store directly (no HTTP round-trip); mutations go through a small JSON API that is easy to script or test with `curl`. |
| **Demo mode** | Without credentials the app shows clearly labelled sample data, so the UI can be explored before connecting a channel. |
| **Plain `fetch` for LLM providers** (`lib/ai.ts`) | Three wire protocols (OpenAI-compatible, Anthropic Messages, Gemini `generateContent`) cover every provider the user asked for without an SDK per vendor. No streaming: the AI features need short JSON answers, not tokens. |
| **Provider keys stay on the server** | Connections live in `.data/ai.json`; the API only returns a masked hint. The browser never sees a key. |
| **MCP server for coding agents** (`/api/mcp`) | Claude Code, Codex and OpenCode can read the channel and the pipeline through a standard protocol instead of screen-scraping the UI. Read-only tools only: no publishing, no file writes. |
| **Dev agent behind a flag** (`ENABLE_DEV_AGENT`) | Running a coding agent on the repository can change files. It is off by default, never uses a shell, and defaults to a read-only mode. |

## Data model

`ClipPlan` (`lib/types.ts`) is the central object:

```
draft ──approve──► approved ──run──► downloading ──► cutting ──► ready ──run──► publishing ──► published
  │                   │                   │             │           │               │
  └───────────────────┴───────────────────┴─────────────┴───────────┴──error──► failed ──retry──► approved
```

A plan carries its source (YouTube video id or local path), the clip definition (start, end,
framing, caption, word-level captions + script, title, description, tags, visibility), the
schedule, the rights confirmation, the rendered output and a log.

Storage layout:

```
.data/
  tokens.json          OAuth credentials (git-ignored, never leaves the machine)
  settings.json        scheduler + defaults + read-only channel id
  plans.json           all clip plans
  activity.json        activity feed (last 200 entries)
  ai.json              AI provider connections (API keys stay on the server)
  agent-runs.json      history of the dev agent (last 20 runs)
  work/<planId>/       source.mp4, source.<lang>.json3, output.mp4, poster.jpg,
                       caption.txt, captions.ass
```

## Pipeline

`preparePlan(id)`:

1. **Download** – `yt-dlp` fetches the source into `.data/work/<id>/source.*` (skipped for a
   local file). Requires `ENABLE_CLIP_DOWNLOAD=true`.
2. **Cut** – `ffmpeg` seeks to the start time and renders a 1080×1920 H.264/AAC clip:
   * `crop`: the largest centered 9:16 rectangle, scaled to fill the frame;
   * `blur`: the whole frame over a blurred, darkened copy of itself;
   * an optional caption is burned in with `drawtext` when the build supports it and a font is
     found (`FONT_PATH` or a system font);
   * optional **word-level captions** (`lib/captions.ts`, rendered by libass): the caption
     tracks of the source (`yt-dlp --write-auto-subs --sub-format json3`, word-timed) are
     clipped to the range; when the source has none, the script typed by the user is aligned
     on the speech segments found with `silencedetect`. The ASS file shows a few words at a
     time and highlights the one being spoken.
3. **Poster** – a small JPEG frame is extracted for the queue preview.

`publishPlan(id)` uploads the rendered file with `videos.insert` (multipart, resumable) and
stores the resulting video id. Titles get ` #Shorts` appended when there is room.

Both steps persist progress (`0-100`) and log lines on the plan; failures set the plan to
`failed` with the error message so it can be retried.

## Scheduler

Every minute (when `ENABLE_AUTO_PUBLISH=true` **and** the scheduler is enabled in Settings):

1. every `approved` plan is rendered (one at a time);
2. every `ready` plan whose `scheduledAt` is in the past is published, as long as
   * the current local hour is one of the configured posting hours,
   * the number of Shorts already published that local day is below the daily limit, and
   * no other Short (published or still waiting) was scheduled within `minGapMinutes`.

Times are evaluated in the configured IANA time zone (`lib/schedule.ts`, pure functions).

## Best moments (audience retention)

`GET /api/youtube/highlights?videoId=…` reads the retention curve of a video
(`dimensions=elapsedVideoTimeRatio`, `metrics=audienceWatchRatio,relativeRetentionPerformance`,
one video per query) and `findHighlights()` (`lib/highlights.ts`) ranks non-overlapping windows
by the average share of viewers still watching. It needs an OAuth-connected channel; demo mode
uses a deterministic sample curve.

## AI module

* `lib/ai.ts` – provider client: presets (FreeLLMAPI, OpenCode Zen, OpenAI, Anthropic, Gemini,
  OpenRouter, Groq, Mistral, DeepSeek, Together, GitHub Models, Ollama, LM Studio, custom),
  base URL normalization, key masking, `chatCompletion`, `listModels`, `testConnection` and a
  tolerant `extractJson`.
* `lib/ai-skills.ts` – the features, each with a strict JSON contract and defensive parsing:
  clip metadata, clip ideas, and the channel analyst (a compact snapshot of the channel, the
  pipeline and the schedule is injected as context).
* `lib/ai-server.ts` – connection lookup, error mapping and a per-process rate limit (20
  requests per minute) that protects the API key.
* Routes: `/api/ai` (CRUD + activation), `/api/ai/test`, `/api/ai/models`, `/api/ai/generate`,
  `/api/ai/chat`.

## Dev agent and MCP

* `lib/agent.ts` – detects Claude Code (`claude`), Codex (`codex`) and OpenCode (`opencode`)
  and runs them in the repository root through `runProcess` (no shell, 10-minute timeout).
  *Plan* mode maps to `--permission-mode plan` / `--sandbox read-only` / `--agent plan`.
* `lib/mcp.ts` – stateless MCP server (Streamable HTTP, JSON-RPC 2.0) with six read-only
  tools. `MCP_TOKEN` adds a bearer check; `APP_PASSWORD` keeps protecting the endpoint while
  no token is set.

## YouTube integration

* **OAuth mode** – `youtube.upload`, `youtube.readonly`, `yt-analytics.readonly` scopes. Used
  for the channel summary, the uploads list, analytics reports and uploads. Tokens are refreshed
  automatically and re-persisted.
* **API key mode** – read-only analysis of a channel id / `@handle` (uploads, views, "trending"
  sort). No uploads, no analytics.
* **Demo mode** – no credentials.

Results are cached in memory for 60 s to keep quota usage low.

## Security model

* The app is designed to run on your machine or on a private server. It has **no user
  accounts**: anyone who can reach it can publish to the connected channel.
* Set `APP_PASSWORD` to require a login (signed, httpOnly session cookie, enforced in
  `proxy.ts`). Put the app behind HTTPS (reverse proxy) when exposed.
* OAuth tokens are stored in plain text in `.data/tokens.json` (mode `0600` recommended).
* Every plan requires an explicit rights confirmation before it can be rendered or published.
* Child processes are spawned without a shell; inputs are passed as argument vectors.
* AI provider keys are stored server-side and never returned to the browser.
* The MCP server exposes read-only tools only. The dev agent is disabled unless
  `ENABLE_DEV_AGENT=true`.

## Limits

* Single Node process: do not run several instances against the same `.data` directory.
* Rendered clips live on local disk; deleting a plan deletes its work directory.
* yt-dlp and ffmpeg must be installed on the host.
