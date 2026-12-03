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
│                                                                              │
│  instrumentation.ts ──► scheduler.ts ──► pipeline.ts ──► tools.ts            │
│        (server boot)     (1 min tick)    (jobs)          (yt-dlp, ffmpeg)    │
│                                               │                              │
│                                               └──► youtube.ts ──► YouTube    │
│                                                     (OAuth2 / API key)       │
│                                                                              │
│  store.ts ──► .data/ (tokens.json, settings.json, plans.json, activity.json) │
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

## Data model

`ClipPlan` (`lib/types.ts`) is the central object:

```
draft ──approve──► approved ──run──► downloading ──► cutting ──► ready ──run──► publishing ──► published
  │                   │                   │             │           │               │
  └───────────────────┴───────────────────┴─────────────┴───────────┴──error──► failed ──retry──► approved
```

A plan carries its source (YouTube video id or local path), the clip definition (start, end,
framing, caption, title, description, tags, visibility), the schedule, the rights confirmation,
the rendered output and a log.

Storage layout:

```
.data/
  tokens.json          OAuth credentials (git-ignored, never leaves the machine)
  settings.json        scheduler + defaults + read-only channel id
  plans.json           all clip plans
  activity.json        activity feed (last 200 entries)
  work/<planId>/       source.mp4, output.mp4, poster.jpg, caption.txt
```

## Pipeline

`preparePlan(id)`:

1. **Download** – `yt-dlp` fetches the source into `.data/work/<id>/source.*` (skipped for a
   local file). Requires `ENABLE_CLIP_DOWNLOAD=true`.
2. **Cut** – `ffmpeg` seeks to the start time and renders a 1080×1920 H.264/AAC clip:
   * `crop`: the largest centered 9:16 rectangle, scaled to fill the frame;
   * `blur`: the whole frame over a blurred, darkened copy of itself;
   * an optional caption is burned in with `drawtext` when the build supports it and a font is
     found (`FONT_PATH` or a system font).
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

## Limits

* Single Node process: do not run several instances against the same `.data` directory.
* Rendered clips live on local disk; deleting a plan deletes its work directory.
* yt-dlp and ffmpeg must be installed on the host.
