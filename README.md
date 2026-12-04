<p align="center">
  <img src="public/logo.svg" alt="Maqass" width="420" />
</p>

# Maqass — long videos, cut into Shorts

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://github.com/zougar99/YouTube-Shorts-Flow/blob/main/LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/zougar99/YouTube-Shorts-Flow?style=social)](https://github.com/zougar99/YouTube-Shorts-Flow)
[![Platform](https://img.shields.io/badge/platform-Web%20%7C%20Next.js-black)](https://github.com/zougar99/YouTube-Shorts-Flow)

> **Maqass** (مقص — *mqass*, "scissors" in Moroccan Arabic) is a **self-hosted dashboard** that
> turns moments of your own long-form videos into YouTube Shorts: clip → caption → schedule →
> publish. Built with Next.js 16, Tailwind CSS, yt-dlp, FFmpeg and the YouTube Data API v3.

---

## 📖 Table of Contents
- [Features](#-features)
- [How It Works](#-how-it-works)
- [Quick Start](#-quick-start)
- [Configuration](#-configuration)
- [Usage Guide](#-usage-guide)
- [API Endpoints](#-api-endpoints)
- [Architecture](#-architecture)
- [Roadmap](#-roadmap)
- [Legal and ToS](#-legal-and-tos)
- [Security](#-security)
- [Troubleshooting](#-troubleshooting)
- [Development](#-development)
- [License](#-license)

---

## ✨ Features

- ✔ **Command-center dashboard** — KPIs with sparklines, channel views, pipeline status, upcoming
  Shorts, recent activity and alerts; dark and light themes; command palette (`Ctrl`/`⌘ K`)
- ✔ **Channel browser** — your uploads with views, likes and a "trending" sort (views per day)
- ✔ **Clip Studio** — pick a start / end, choose *center crop* or *blur background*, burn a caption
- ✔ **Best moments** — the Studio suggests the clips that hold attention best, from the audience
  retention curve of the video; one click creates a draft for each of them (AI-written titles
  when a provider is connected)
- ✔ **Word-level captions** — words appear a few at a time, the one being spoken is highlighted
  (uses the captions of the source video, or a script timed on the pauses of the audio); four
  **caption styles** (Classic, Bold, Box, Minimal) with size, words per line, highlight colour
  and position in **Settings → Caption style**
- ✔ **Duplicate guard** — the Studio warns when a range overlaps a clip that is already planned
  or published
- ✔ **Render pipeline** — yt-dlp downloads the source, FFmpeg renders a 1080×1920 clip + poster
- ✔ **Local files** — use the original file on disk instead of downloading
- ✔ **Queue** — draft → approve → render → ready → publish, with progress, logs and video preview
- ✔ **Scheduler** — daily limit, posting hours, minimum gap and time zone; renders and publishes
  automatically
- ✔ **Calendar** — weekly view of everything that is scheduled
- ✔ **Analytics** — channel views over the last 28 days and stats of the Shorts published here
- ✔ **AI Studio** — titles, descriptions, tags, clip ideas and a channel analyst, with **any LLM
  provider**: FreeLLMAPI, OpenCode Zen, OpenAI, Anthropic, Gemini, OpenRouter, Groq, Mistral,
  DeepSeek, Together, GitHub Models, Ollama, LM Studio or any OpenAI-compatible endpoint
- ✔ **Dev Agent** — run Claude Code, Codex or OpenCode on this repository from the browser
  (read-only plan mode by default), or connect them through the built-in **MCP server**
- ✔ **Ideas** — write what you want to change or add; the app mixes each idea with its own
  suggestions (or with an LLM when a provider is connected), and one click sends it to the
  Dev Agent. The 40+ built-in suggestions can be searched and filtered by category, and your
  ideas export as Markdown
- ✔ **Backup and restore** — export plans, ideas and settings as a JSON file, restore by merge
- ✔ **Installable** — works as a phone or desktop app (web app manifest)
- ✔ **OAuth publishing** — uploads through the official YouTube Data API v3
- ✔ **Read-only mode** — analyse any channel with just an API key
- ✔ **Demo mode** — explore the whole interface before connecting a channel
- ✔ **No database** — everything lives in a local `.data/` folder
- ✔ **Health check** — `GET /api/health` for uptime monitors and container health checks

---

## 🔮 How It Works

```
   Your channel                    Pipeline                        Output
 ┌──────────────┐          ┌──────────────────┐            ┌──────────────────┐
 │ Long-form    │─────────►│ 1. Download      │───────────►│ 9:16 clip        │
 │ video        │          │    (yt-dlp)      │            │ + poster         │
 └──────────────┘          └────────┬─────────┘            └────────┬─────────┘
                                   │                               │
                          ┌────────▼─────────┐            ┌────────▼─────────┐
                          │ 2. Cut + caption │───────────►│ 4. Publish       │
                          │    (FFmpeg)      │            │    (YouTube API) │
                          └──────────────────┘            └──────────────────┘
```

---

## 🚀 Quick Start

### Prerequisites

| Tool | Version | Install |
| --- | --- | --- |
| Node.js | 20.9+ | [nodejs.org](https://nodejs.org) |
| yt-dlp | any recent | `winget install yt-dlp` · `brew install yt-dlp` · `pipx install yt-dlp` |
| FFmpeg | any recent | `winget install Gyan.FFmpeg` · `brew install ffmpeg` · `apt install ffmpeg` |

yt-dlp and FFmpeg are only needed to **render** clips. Everything else works without them.

### Run it

```bash
git clone https://github.com/zougar99/YouTube-Shorts-Flow.git
cd YouTube-Shorts-Flow

npm install

cp .env.example .env.local      # then edit .env.local (see below)
npm run dev                     # http://localhost:3000
```

Open <http://localhost:3000>. Without credentials the app starts in **demo mode** with sample
data; click **Load demo plans** in Settings to populate the queue.

### Connect your channel

1. In the [Google Cloud console](https://console.cloud.google.com/apis/credentials), create an
   OAuth 2.0 client (Web application) and enable the **YouTube Data API v3** and the
   **YouTube Analytics API**.
2. Add `http://localhost:3000/api/youtube/callback` as an authorized redirect URI.
3. Put the client id / secret in `.env.local` and restart the server.
4. Go to **Settings → Connect YouTube**.

---

## 📄 Configuration

All variables are documented in [`.env.example`](.env.example).

| Variable | Required | Description |
| --- | --- | --- |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | for uploads | OAuth 2.0 credentials |
| `GOOGLE_REDIRECT_URI` | for uploads | Must match Google Cloud, e.g. `http://localhost:3000/api/youtube/callback` |
| `YOUTUBE_API_KEY` | optional | Read-only channel analysis without OAuth |
| `YOUTUBE_CHANNEL_ID` | optional | Channel id, `@handle` or URL used with the API key |
| `ENABLE_CLIP_DOWNLOAD` | optional | Allow downloading the source with yt-dlp |
| `ENABLE_AUTO_PUBLISH` | optional | Allow the scheduler to render and publish automatically |
| `YTDLP_PATH` / `FFMPEG_PATH` | optional | Absolute paths when the binaries are not on `PATH` |
| `FONT_PATH` | optional | TrueType font used for burned-in captions |
| `APP_TIMEZONE`, `POST_HOURS`, `DAILY_POST_LIMIT` | optional | Scheduler defaults (also editable in Settings) |
| `DATA_DIR` | optional | Where `.data` is stored (default `./.data`) |
| `APP_PASSWORD` | recommended | Password protecting the whole app |
| `ALLOWED_DEV_ORIGINS` | optional | Extra dev origins when behind a proxy or tunnel |
| `SUBTITLE_LANGS` | optional | Caption tracks fetched for word-level captions (default `en.*,fr.*,ar.*,es.*`) |
| `AI_KIND`, `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` | optional | LLM provider used by the AI Studio when none is set in the UI |
| `ENABLE_DEV_AGENT` | optional | Allow the Dev Agent page to run local coding agents (off by default) |
| `DEV_AGENT_COMMAND`, `DEV_AGENT_ARGS` | optional | Custom coding agent command |
| `MCP_TOKEN` | optional | Bearer token required by `/api/mcp` |
| `MCP_ALLOWED_ORIGINS` | optional | Extra browser origins allowed to call `/api/mcp` |

---

## 🧰 Usage Guide

### 1. Pick a video
Open **Channel**, sort by *Trending* to find your best performers, and click **Create clip**.

### 2. Define the Short
In **Clip Studio**: choose the start and end (up to 3:00) — or click **Best moments** to get
suggestions from the retention curve — then the framing, an optional caption, word-level
captions, the title, description, tags, visibility and a publishing slot. Confirm that you own
the content. *Create & approve* sends the plan to the queue.

### 3. Render and publish
In **Queue**: **Render now** downloads and cuts the clip; watch the progress and preview the
result; **Publish now** uploads it, or **Schedule** it. With the scheduler enabled, approved
plans are rendered and published on their own.

### 4. Use the AI Studio
Add a provider in **Settings → AI** (protocol, base URL, model, API key), then test it. In
**AI Studio**:

* **Titles & description** — five title options, a description, tags and a caption for a clip,
  in the language of your choice; one click opens the result in the Studio.
* **Clip ideas** — moments of a long video that could work as standalone Shorts. Paste a
  transcript with timestamps for accurate timings.
* **Channel analyst** — ask questions about your videos, your pipeline and your schedule.

API keys never reach the browser: they are stored on the server in `.data/ai.json` and only a
masked hint is shown.

### 5. Link a coding agent
The **Dev Agent** page has two ways to work with Claude Code, Codex, OpenCode or any other
coding agent:

* **From the browser** — set `ENABLE_DEV_AGENT=true`, pick an agent and a mode. *Plan* is
  read-only; *Edit* lets the agent change the repository. The output and the history of runs are
  shown on the page.
* **Through MCP** — `/api/mcp` exposes read-only tools (`get_channel`, `list_videos`,
  `get_analytics`, `list_plans`, `list_ideas`, `get_settings`, `get_status`). Copy the ready-made
  config for Claude Code (`.mcp.json`), Codex (`config.toml`) or OpenCode (`opencode.json`) from
  the page. Set `MCP_TOKEN` to require a bearer token.

### 6. Collect and mix ideas
In **Ideas**, write what you would like to change or add, in your own words. **Mix with
suggestions** combines the idea with the built-in backlog (keyword matching, or the connected LLM
when there is one). Keep a suggestion as an idea of its own, change the status, or click **Start
in Dev Agent** to open it pre-filled in the Dev Agent. The **Suggestions** column lists the
backlog with a search box and a filter by category; what is already in the app is hidden behind
a checkbox. **Add** copies a suggestion to your ideas, and **Export** downloads your ideas as a
Markdown file.

### 7. Back up
**Settings → Backup** downloads the plans, ideas and settings as a JSON file (OAuth tokens and AI
keys are never included). **Restore from a file** merges a backup back in: items with the same id
are replaced, the others are kept.

---

## 🌐 API Endpoints

| Method | Route | Description |
| --- | --- | --- |
| GET | `/api/status` | Connection mode, counts, scheduler state, environment flags |
| GET | `/api/health` | Liveness probe: version, mode and uptime (stays public with `APP_PASSWORD`) |
| GET | `/api/plans` | List clip plans |
| POST | `/api/plans` | Create a plan (validated) |
| GET / PATCH / DELETE | `/api/plans/[id]` | Read, update (`approve`, `retry`, `reset`, `unschedule`, fields) or delete a plan |
| POST | `/api/plans/[id]/run` | Start a job: `prepare`, `publish` or `auto` |
| GET | `/api/plans/[id]/media` | Stream the rendered clip (`?type=poster` for the poster) |
| POST | `/api/scheduler/run` | Run one scheduler tick now |
| GET / PUT | `/api/settings` | Read or update settings |
| GET | `/api/youtube/channel` | Channel summary and uploads |
| GET | `/api/youtube/analytics` | Daily views and stats of published Shorts |
| GET | `/api/youtube/highlights` | Best moments of a video from its retention curve |
| GET | `/api/youtube/auth` · `/api/youtube/callback` | OAuth flow |
| POST | `/api/youtube/disconnect` | Revoke and delete the stored tokens |
| GET | `/api/tools` | yt-dlp / FFmpeg detection (`?refresh=1` to re-check) |
| POST | `/api/demo` | Load (`seed`) or remove (`clear`) demo plans |
| GET / POST / PATCH / DELETE | `/api/ai` | List, add, update, activate or delete AI providers |
| POST | `/api/ai/test` | Check the credentials of a provider |
| GET / POST | `/api/ai/models` | Models offered by a provider |
| POST | `/api/ai/generate` | `metadata` (titles, description, tags) or `clips` (clip ideas) |
| POST | `/api/ai/chat` | Channel analyst chat |
| GET / POST | `/api/agent` | Installed coding agents, run history, run an agent |
| POST | `/api/mcp` | MCP server (JSON-RPC 2.0 over Streamable HTTP) |
| GET / POST | `/api/ideas` | List ideas and the built-in suggestions; add an idea (or a suggestion) |
| PATCH / DELETE | `/api/ideas/[id]` | Status, text, add / remove a suggestion, delete |
| POST | `/api/ideas/[id]/mix` | Mix an idea with the suggestions (LLM when connected, keyword matching otherwise) |
| GET / POST | `/api/backup` | Download a backup; restore one (merge by id) |
| GET | `/manifest.webmanifest` | Web app manifest (installable app) |

Example:

```bash
curl -X POST http://localhost:3000/api/plans \
  -H 'Content-Type: application/json' \
  -d '{
    "source": { "type": "youtube", "videoId": "dQw4w9WgXcQ" },
    "clip": { "startSec": 30, "endSec": 75, "fit": "crop", "title": "My Short", "privacy": "private" },
    "rightsConfirmed": true
  }'
```

---

## 🏗 Architecture

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): data model, pipeline, scheduler, storage
layout and design decisions.

```
app/                 pages (App Router) and API route handlers
components/          client components (queue board, studio form, sidebar…)
lib/                 store, pipeline, scheduler, YouTube client, tools, validation
proxy.ts             optional password gate (APP_PASSWORD)
instrumentation.ts   boots the in-process scheduler
tests/               unit tests (node:test)
```

---

## 🔄 Roadmap

The prioritized backlog lives in [docs/IDEAS.md](docs/IDEAS.md). Shipped recently: the new name,
logo and icons, a larger and searchable list of suggestions, Markdown export of ideas and a health
check endpoint, on top of caption styles, the duplicate guard, the Ideas mixer, backup / restore
and the installable app. Next ideas:

1. Smart vertical crop that follows the speaker
2. Hook score for the first three seconds of a clip
3. Most-replayed highlights of the long video

---

## ⚖ Legal and ToS

* Uploading, channel data and analytics use the **official YouTube Data API v3** with OAuth.
* Rendering downloads the source video with **yt-dlp**, which is not an official YouTube
  feature. Downloading from YouTube may be against its Terms of Service. Only use it for
  videos you own, or use a **local file** as the source. You are responsible for complying
  with YouTube's terms and with copyright law.
* Every plan requires an explicit confirmation that you own (or are licensed to use) the source
  content before it can be rendered or published.

---

## 🔐 Security

The app has no user accounts: anyone who can reach it can publish to the connected channel.
Keep it on your machine, or set `APP_PASSWORD` and put it behind HTTPS (for example behind a
reverse proxy). OAuth tokens are stored in plain text in `.data/tokens.json`; the folder is
git-ignored.

* **AI keys** are stored server-side in `.data/ai.json` and are never sent to the browser.
* **Dev Agent** (`ENABLE_DEV_AGENT`) can modify this repository: keep it off unless you need
  it, and never enable it on a public instance.
* **MCP** (`/api/mcp`) is read-only. Without `MCP_TOKEN` it is open to local clients; with
  `APP_PASSWORD` set and no `MCP_TOKEN`, it stays behind the password.

---

## 🚧 Troubleshooting

| Problem | Solution |
| --- | --- |
| **OAuth fails** | The redirect URI in Google Cloud must match `GOOGLE_REDIRECT_URI` exactly |
| **"yt-dlp was not found"** | Install it or set `YTDLP_PATH`, then restart the server and re-check in Settings |
| **"ffmpeg was not found"** | Install it or set `FFMPEG_PATH` |
| **Clip download is disabled** | Set `ENABLE_CLIP_DOWNLOAD=true` in `.env.local` and restart |
| **Caption not burned in** | This FFmpeg build has no `drawtext` filter, or no font was found: set `FONT_PATH` |
| **Word-level captions missing** | The source has no captions and no script was given, or this FFmpeg build has no libass. Check the plan logs |
| **"No AI provider is active"** | Add one in Settings → AI, or set `AI_BASE_URL`, `AI_API_KEY` and `AI_MODEL` |
| **AI request fails with 401/403** | Wrong key or base URL: click **Test** in Settings → AI. Some gateways require a model that speaks the OpenAI protocol |
| **Dev agent not available** | Set `ENABLE_DEV_AGENT=true`, install the agent CLI and restart the server |
| **MCP client gets 401** | `MCP_TOKEN` is set: pass it as `Authorization: Bearer …` |
| **Nothing is published automatically** | `ENABLE_AUTO_PUBLISH=true` **and** the scheduler enabled in Settings; check posting hours and the daily limit |
| **Uploads fail with 403** | The OAuth consent screen is in *Testing* mode: add your account as a test user |
| **Port already in use** | `npm run dev -- -p 3001` |

---

## 🛠 Development

```bash
npm run dev        # development server
npm run build      # production build
npm run start      # production server
npm run lint       # ESLint
npm run typecheck  # TypeScript
npm test           # unit tests (node:test)
```

---

## 📐 License

MIT — see [LICENSE](LICENSE).

---

<p align="center">
  Made with 🎬 and ❤️ by <a href="https://github.com/zougar99">zougar99</a>
</p>
