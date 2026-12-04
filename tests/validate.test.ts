import assert from "node:assert/strict";
import test from "node:test";
import { extractVideoId, validatePlanInput } from "../lib/validate";

const VALID = {
  source: { type: "youtube", videoId: "dQw4w9WgXcQ", title: "My video", durationSec: 600 },
  clip: {
    startSec: 30,
    endSec: 75,
    fit: "crop",
    title: "A great moment",
    description: "Hello",
    tags: ["#editing", "tips"],
    privacy: "unlisted",
    caption: "EDIT FASTER",
  },
  rightsConfirmed: true,
  scheduledAt: "2026-12-05T12:00:00Z",
};

test("extractVideoId", () => {
  assert.equal(extractVideoId("dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(extractVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42"), "dQw4w9WgXcQ");
  assert.equal(extractVideoId("https://youtu.be/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(extractVideoId("https://www.youtube.com/shorts/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(extractVideoId("https://www.youtube.com/live/dQw4w9WgXcQ?feature=share"), "dQw4w9WgXcQ");
  assert.equal(extractVideoId("https://m.youtube.com/watch?v=dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(extractVideoId("https://example.com/watch?v=dQw4w9WgXcQ"), null);
  assert.equal(extractVideoId("not a url"), null);
  assert.equal(extractVideoId(""), null);
});

test("validatePlanInput accepts a valid plan and normalizes it", () => {
  const result = validatePlanInput(VALID);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.source.videoId, "dQw4w9WgXcQ");
  assert.equal(result.value.source.url, "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  assert.deepEqual(result.value.clip.tags, ["editing", "tips"]);
  assert.equal(result.value.scheduledAt, "2026-12-05T12:00:00.000Z");
});

test("validatePlanInput requires the rights confirmation", () => {
  const result = validatePlanInput({ ...VALID, rightsConfirmed: false });
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.ok(result.errors.some((error) => error.includes("own")));
});

test("validatePlanInput rejects clips that are too long or reversed", () => {
  const tooLong = validatePlanInput({
    ...VALID,
    clip: { ...VALID.clip, startSec: 0, endSec: 181 },
  });
  assert.equal(tooLong.ok, false);

  const reversed = validatePlanInput({
    ...VALID,
    clip: { ...VALID.clip, startSec: 80, endSec: 30 },
  });
  assert.equal(reversed.ok, false);

  const pastEnd = validatePlanInput({
    ...VALID,
    clip: { ...VALID.clip, startSec: 500, endSec: 700 },
  });
  assert.equal(pastEnd.ok, false);
});

test("validatePlanInput checks titles, privacy and fit", () => {
  const noTitle = validatePlanInput({ ...VALID, clip: { ...VALID.clip, title: "  " } });
  assert.equal(noTitle.ok, false);

  const longTitle = validatePlanInput({
    ...VALID,
    clip: { ...VALID.clip, title: "x".repeat(101) },
  });
  assert.equal(longTitle.ok, false);

  const badPrivacy = validatePlanInput({
    ...VALID,
    clip: { ...VALID.clip, privacy: "secret" },
  });
  assert.equal(badPrivacy.ok, false);

  const badFit = validatePlanInput({ ...VALID, clip: { ...VALID.clip, fit: "stretch" } });
  assert.equal(badFit.ok, false);
});

test("validatePlanInput accepts a YouTube URL instead of an id", () => {
  const result = validatePlanInput({
    ...VALID,
    source: { type: "youtube", url: "https://youtu.be/dQw4w9WgXcQ" },
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.source.videoId, "dQw4w9WgXcQ");
});

test("validatePlanInput requires an absolute path for local files", () => {
  const relative = validatePlanInput({
    ...VALID,
    source: { type: "local", path: "videos/clip.mp4" },
  });
  assert.equal(relative.ok, false);

  const absolute = validatePlanInput({
    ...VALID,
    source: { type: "local", path: "/srv/videos/clip.mp4" },
  });
  assert.equal(absolute.ok, true);
  if (!absolute.ok) return;
  assert.equal(absolute.value.source.title, "clip.mp4");

  const windows = validatePlanInput({
    ...VALID,
    source: { type: "local", path: "C:\\Videos\\clip.mp4" },
  });
  assert.equal(windows.ok, true);
});

test("validatePlanInput rejects an invalid schedule", () => {
  const result = validatePlanInput({ ...VALID, scheduledAt: "tomorrow" });
  assert.equal(result.ok, false);

  const none = validatePlanInput({ ...VALID, scheduledAt: null });
  assert.equal(none.ok, true);
  if (!none.ok) return;
  assert.equal(none.value.scheduledAt, null);
});
