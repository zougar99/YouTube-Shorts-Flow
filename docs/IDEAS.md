# Feature ideas

A prioritized backlog for Shorts Flow. Effort: **S** (a day), **M** (a few days), **L** (weeks).
Impact is about growth of the channel, not about code size.

## Shipped in v0.2

Dashboard, channel browser with "trending" sort, clip studio (crop / blur framing, burned-in
caption), queue with render + publish + schedule, weekly calendar, analytics, settings,
OAuth + API-key + demo modes, in-process scheduler with daily limit and posting hours, optional
password protection.

## Recommended next (in this order)

### 1. Automatic highlight detection — M, high impact

Use the YouTube Analytics API to fetch the **audience retention** curve of a long video
(`dimensions=elapsedVideoTime`, `metrics=audienceWatchRatio`) and propose the segments that are
replayed the most. The Studio would show "Suggested moments" with one-click "Create clip".

*Why first:* it removes the manual work of scrubbing through videos, and it is based on real
viewer behaviour instead of guesswork. It also needs no AI service.

### 2. Word-level captions — M/L, high impact

Most successful Shorts have animated captions. Fetch the transcript (YouTube captions API for
your own videos, or a local Whisper model for anything else), keep word timings, and burn in
karaoke-style subtitles with ffmpeg's `ass` / `subtitles` filter (libass). Add a few caption
styles (font, colours, position, highlight word).

*Why second:* the biggest quality gap between a raw cut and a Short that holds attention.

### 3. AI titles, descriptions and hashtags — S/M, medium-high impact

Send the transcript of the selected segment to an LLM (OpenAI, Gemini, or a local Ollama model)
and generate a title, a description and tags. Keep a manual override. The README already
mentions OpenAI / Gemini, so the keys are expected.

## Tier 1 — content quality

| Idea | What | Effort |
| --- | --- | --- |
| Thumbnail / cover picker | Scrub the rendered clip, pick a frame, overlay the title, upload with `thumbnails.set`. | S/M |
| Best time to post | Replace fixed posting hours with hours derived from the channel's own analytics (views by hour and day of week). | M |
| Retention feedback loop | Show retention curves and "hook rate" for published Shorts, and use them to improve highlight detection. | M |
| Dynamic zooms and speed ramps | Punch-in zooms on sentence boundaries and slight speed changes to keep retention. | M |
| Music bed and sound design | Add a royalty-free music track under the clip with ducking. | M |
| Multi-language dubbing | TTS voice-over or subtitles in other languages (20+ languages in the original README). | L |

## Tier 2 — workflow and distribution

| Idea | What | Effort |
| --- | --- | --- |
| Batch mode | "Cut N clips from this video": generate several plans from the suggested highlights in one click. | M |
| Autopilot calendar | Fill the week automatically: pick the best unused highlights until the daily limit is reached. | M |
| Multi-platform publishing | Publish the same clip to TikTok, Instagram Reels and Facebook Reels with per-platform titles. | L |
| Team review | Roles (editor / reviewer), comments on a clip, shareable review links. | L |
| Notifications | Telegram, Discord or e-mail when a Short is published or fails. | S |
| Sheets / Notion sync | Export the calendar and analytics to Google Sheets; import an ideas list. | S/M |
| Webhook / automation | Trigger plan creation from n8n, Zapier or Make through the existing JSON API. | S |
| Mobile PWA | Installable app to approve and publish from a phone. | M |

## Tier 3 — reliability and polish

| Idea | What | Effort |
| --- | --- | --- |
| Docker image | One command to run everything, with ffmpeg and yt-dlp baked in. | M |
| Backup and restore | Export / import `.data` (plans + settings); optional sync of rendered clips to object storage. | S/M |
| Retry with backoff | Retry transient upload failures and alert when the scheduler has not ticked for a while. | S |
| Duplicate guard | Warn when a planned clip overlaps a segment that was already published. | S |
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
