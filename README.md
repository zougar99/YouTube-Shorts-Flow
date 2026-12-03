# 🤖 YouTube Shorts Flow — Automated Shorts Pipeline

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://github.com/zougar99/YouTube-Shorts-Flow/blob/main/LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/zougar99/YouTube-Shorts-Flow?style=social)](https://github.com/zougar99/YouTube-Shorts-Flow)
[![Platform](https://img.shields.io/badge/platform-Web%20%7C%20Next.js-black)](https://github.com/zougar99/YouTube-Shorts-Flow)

> **Self-hosted dashboard** that turns moments of your own long-form videos into YouTube Shorts:
> clip → caption → schedule → publish. Built with Next.js 16, Tailwind CSS, yt-dlp, FFmpeg and
> the YouTube Data API v3.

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

- ✔ **Channel browser** — your uploads with views, likes and a "trending" sort (views per day)
- ✔ **Clip Studio** — pick a start / end, choose *center crop* or *blur background*, burn a caption
- ✔ **Render pipeline** — yt-dlp downloads the source, FFmpeg renders a 1080×1920 clip + poster
- ✔ **Local files** — use the original file on disk instead of downloading
- ✔ **Queue** — draft → approve → render → ready → publish, with progress, logs and video preview
- ✔ **Scheduler** — daily limit, posting hours and time zone; renders and publishes automatically
- ✔ **Calendar** — weekly view of everything that is scheduled
- ✔ **Analytics** — channel views over the last 28 days and stats of the Shorts published here
- ✔ **OAuth publishing** — uploads through the official YouTube Data API v3
- ✔ **Read-only mode** — analyse any channel with just an API key
- ✔ **Demo mode** — explore the whole interface before connecting a channel
- ✔ **No database** — everything lives in a local `.data/` folder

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

---

## 🧰 Usage Guide

### 1. Pick a video
Open **Channel**, sort by *Trending* to find your best performers, and click **Create clip**.

### 2. Define the Short
In **Clip Studio**: choose the start and end (up to 3:00), the framing, an optional caption,
the title, description, tags, visibility and a publishing slot. Confirm that you own the
content. *Create & approve* sends the plan to the queue.

### 3. Render and publish
In **Queue**: **Render now** downloads and cuts the clip; watch the progress and preview the
result; **Publish now** uploads it, or **Schedule** it. With the scheduler enabled, approved
plans are rendered and published on their own.

---

## 🌐 API Endpoints

| Method | Route | Description |
| --- | --- | --- |
| GET | `/api/status` | Connection mode, counts, scheduler state, environment flags |
| GET | `/api/plans` | List clip plans |
| POST | `/api/plans` | Create a plan (validated) |
| GET / PATCH / DELETE | `/api/plans/[id]` | Read, update (`approve`, `retry`, `reset`, `unschedule`, fields) or delete a plan |
| POST | `/api/plans/[id]/run` | Start a job: `prepare`, `publish` or `auto` |
| GET | `/api/plans/[id]/media` | Stream the rendered clip (`?type=poster` for the poster) |
| POST | `/api/scheduler/run` | Run one scheduler tick now |
| GET / PUT | `/api/settings` | Read or update settings |
| GET | `/api/youtube/channel` | Channel summary and uploads |
| GET | `/api/youtube/analytics` | Daily views and stats of published Shorts |
| GET | `/api/youtube/auth` · `/api/youtube/callback` | OAuth flow |
| POST | `/api/youtube/disconnect` | Revoke and delete the stored tokens |
| GET | `/api/tools` | yt-dlp / FFmpeg detection (`?refresh=1` to re-check) |
| POST | `/api/demo` | Load (`seed`) or remove (`clear`) demo plans |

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

The prioritized backlog lives in [docs/IDEAS.md](docs/IDEAS.md). Top three:

1. Automatic highlight detection from audience-retention data
2. Word-level animated captions
3. AI-generated titles, descriptions and hashtags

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

---

## 🚧 Troubleshooting

| Problem | Solution |
| --- | --- |
| **OAuth fails** | The redirect URI in Google Cloud must match `GOOGLE_REDIRECT_URI` exactly |
| **"yt-dlp was not found"** | Install it or set `YTDLP_PATH`, then restart the server and re-check in Settings |
| **"ffmpeg was not found"** | Install it or set `FFMPEG_PATH` |
| **Clip download is disabled** | Set `ENABLE_CLIP_DOWNLOAD=true` in `.env.local` and restart |
| **Caption not burned in** | This FFmpeg build has no `drawtext` filter, or no font was found: set `FONT_PATH` |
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
