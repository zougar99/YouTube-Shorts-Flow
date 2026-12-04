# Feature ideas

A prioritized backlog for Shorts Flow. Effort: **S** (a day), **M** (a few days), **L** (weeks).
Impact is about growth of the channel, not about code size.

## Shipped in v0.2

Dashboard, channel browser with "trending" sort, clip studio (crop / blur framing, burned-in
caption), queue with render + publish + schedule, weekly calendar, analytics, settings,
OAuth + API-key + demo modes, in-process scheduler with daily limit, posting hours and minimum
gap, optional password protection.

## Shipped in v0.3

* **Command-center dashboard** — KPIs with sparklines, channel views, pipeline status, upcoming
  Shorts, activity and alerts; dark / light themes; command palette.
* **Automatic highlight detection** — the Studio suggests the best moments of a video from its
  audience-retention curve (`/api/youtube/highlights`), and creates a draft for each of them
  in one click.
* **Word-level captions** — libass subtitles with the spoken word highlighted, from the captions
  of the source video or from a script timed on the pauses of the audio.
* **AI Studio** — titles, descriptions, tags, clip ideas and a channel analyst with any LLM
  provider (FreeLLMAPI, OpenCode Zen, OpenAI, Anthropic, Gemini, OpenRouter, Ollama, …).
* **Dev Agent + MCP server** — run Claude Code / Codex / OpenCode from the browser, or connect
  them to the read-only MCP endpoint `/api/mcp`.

## Shipped in v0.4

* **Responsive dashboard fix** — the dashboard was squeezed on phones and tablets (below 1024px):
  the layout now stacks correctly and the bottom tab bar stays at the bottom.
* **Ideas mixer** — an Ideas page where you write what you want to change or add; each idea is
  mixed with the built-in suggestions (keyword matching, or the connected LLM), can be kept as
  its own idea, and is sent pre-filled to the Dev Agent. The suggestions are exposed to MCP
  through `list_ideas`.
* **Caption styles** — Classic, Bold, Box and Minimal presets, with font size, words per line,
  highlight colour, position and uppercase in the settings; the renderer applies them.
* **Duplicate guard** — the Studio warns when the chosen range overlaps a clip that is already
  planned or published, and "Create drafts" skips the moments already planned.
* **Backup and restore** — export plans, ideas and settings as JSON (`GET /api/backup`), restore
  by merge (`POST /api/backup`); secrets are never exported.
* **Installable app** — web app manifest and icons: the dashboard can be installed on a phone.

## Recommended next (in this order)

### 1. Autopilot calendar — M, high impact

Fill the week automatically: pick the best unused highlights of the channel until the daily
limit is reached, write the titles with the AI provider and schedule the drafts.

### 2. Best time to post — M, high impact

Replace fixed posting hours with hours derived from the channel's own analytics (views by hour
and day of week), with a manual override.

### 3. Thumbnail / cover picker — S/M, medium impact

Scrub the rendered clip, pick a frame, overlay the title, upload with `thumbnails.set`.

## Tier 1 — content quality

| Idea | What | Effort |
| --- | --- | --- |
| Thumbnail / cover picker | Scrub the rendered clip, pick a frame, overlay the title, upload with `thumbnails.set`. | S/M |
| Best time to post | Replace fixed posting hours with hours derived from the channel's own analytics (views by hour and day of week). | M |
| Retention feedback loop | Show retention curves and "hook rate" for published Shorts, and use them to improve highlight detection. | M |
| Transcript-aware AI | Send the real transcript of the selected segment to the LLM instead of the title and description. | M |
| Dynamic zooms and speed ramps | Punch-in zooms on sentence boundaries and slight speed changes to keep retention. | M |
| Music bed and sound design | Add a royalty-free music track under the clip with ducking. | M |
| Multi-language dubbing | TTS voice-over or subtitles in other languages (20+ languages in the original README). | L |

## Tier 2 — workflow and distribution

| Idea | What | Effort |
| --- | --- | --- |
| Multi-platform publishing | Publish the same clip to TikTok, Instagram Reels and Facebook Reels with per-platform titles. | L |
| Team review | Roles (editor / reviewer), comments on a clip, shareable review links. | L |
| MCP write tools | Let a coding agent create draft plans or change the schedule through MCP, behind an explicit opt-in. | M |
| Notifications | Telegram, Discord or e-mail when a Short is published or fails. | S |
| Sheets / Notion sync | Export the calendar and analytics to Google Sheets; import an ideas list (the Ideas page already accepts them through `/api/ideas`). | S/M |
| Webhook / automation | Trigger plan creation from n8n, Zapier or Make through the existing JSON API. | S |

## Tier 3 — reliability and polish

| Idea | What | Effort |
| --- | --- | --- |
| Docker image | One command to run everything, with ffmpeg and yt-dlp baked in. | M |
| Retry with backoff | Retry transient upload failures and alert when the scheduler has not ticked for a while. | S |
| Content ID pre-check | Flag music-heavy segments before publishing. | M |
| Localization | French, Arabic (RTL) and English UI. | M |
| A/B titles | Change the title of a published Short after a few hours and keep the variant with better velocity. | M |

## Ideas that need care

* **Re-uploading other creators' content** is a copyright and ToS problem, not a feature. The
  app is deliberately built around *your own* channel and requires a rights confirmation.
* **Scraping TikTok / Twitter for trends** (mentioned in the old README) is fragile and often
  against the platforms' terms. A safer alternative is YouTube's own trending data and the
  channel's analytics.
* **Auto-generated thumbnails using faces** need care about likeness and disclosure.
