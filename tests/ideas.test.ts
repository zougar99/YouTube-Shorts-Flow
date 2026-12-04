import assert from "node:assert/strict";
import { test } from "node:test";
import { BACKLOG, ideaPrompt, ideasToMarkdown, matchBacklog, mixIdeaLocally, tokenize } from "../lib/ideas";
import type { Idea } from "../lib/types";

test("tokenize lowercases, strips accents and drops stop words", () => {
  assert.deepEqual(tokenize("  The Idée: publish to TikTok! "), ["idee", "publish", "tiktok"]);
  assert.deepEqual(tokenize(""), []);
});

test("the backlog has unique ids and complete entries", () => {
  const ids = new Set(BACKLOG.map((item) => item.id));
  assert.equal(ids.size, BACKLOG.length);
  for (const item of BACKLOG) {
    assert.ok(item.title.length > 3);
    assert.ok(item.description.length > 20);
    assert.ok(item.keywords.length > 0);
  }
});

test("matchBacklog ranks the closest suggestion first", () => {
  const [best] = matchBacklog({
    title: "Publish my clips on TikTok and Instagram Reels",
    category: "workflow",
  });
  assert.equal(best.item.id, "multi-platform");
});

test("matchBacklog understands french and darija words", () => {
  const [best] = matchBacklog({ title: "notifications telegram pour les clips" });
  assert.equal(best.item.id, "notifications");
});

test("matchBacklog returns nothing when nothing is related", () => {
  assert.deepEqual(matchBacklog({ title: "zzzz qqqq", notes: "wwww", category: "other" }), []);
});

test("matchBacklog drops weak matches and completes with the category", () => {
  const matches = matchBacklog({
    title: "Send me a Telegram message when a Short is published",
    notes: "Also when a render fails.",
    category: "workflow",
  });
  assert.equal(matches[0].item.id, "notifications");
  assert.equal(matches.length, 3);
  assert.ok(matches.slice(1).every((match) => match.item.category === "workflow"));
  // "Comment mining" only shared the word "short": it is not related enough.
  assert.ok(!matches.some((match) => match.item.id === "comment-mining"));
});

test("matchBacklog uses the category as a weak signal", () => {
  const matches = matchBacklog({ title: "something completely new", category: "analytics" });
  assert.ok(matches.length > 0);
  assert.ok(matches.every((match) => match.item.category === "analytics"));
});

test("mixIdeaLocally returns backlog suggestions with stable ids", () => {
  const mixes = mixIdeaLocally({ title: "Add a music track under the clip" });
  assert.ok(mixes.length > 0);
  assert.ok(mixes.every((mix) => mix.source === "backlog" && mix.id.startsWith("backlog:")));
  assert.deepEqual(
    mixes.map((mix) => mix.title),
    mixIdeaLocally({ title: "Add a music track under the clip" }).map((mix) => mix.title),
  );
});

test("suggestions that are already in the app are never offered", () => {
  // "Caption styles" ships with the app: the mixer must not propose it again.
  const matches = matchBacklog({ title: "Better captions with my own font and colours" });
  assert.ok(!matches.some((match) => match.item.id === "caption-styles"));
  const custom = [
    {
      id: "done",
      title: "Caption styles",
      description: "Presets for the word-level captions, already implemented.",
      category: "content" as const,
      effort: "S" as const,
      impact: "medium" as const,
      keywords: ["caption", "font"],
      shipped: true,
    },
    {
      id: "todo",
      title: "Caption translation",
      description: "Translate the caption lines and keep the word timing.",
      category: "content" as const,
      effort: "M" as const,
      impact: "medium" as const,
      keywords: ["caption", "translate"],
    },
  ];
  const offered = matchBacklog({ title: "captions with another font", category: "content" }, 3, custom);
  assert.deepEqual(
    offered.map((match) => match.item.id),
    ["todo"],
  );
});

test("the category filler skips shipped suggestions too", () => {
  const matches = matchBacklog({ title: "something completely new", category: "workflow" });
  assert.ok(matches.length > 0);
  assert.ok(matches.every((match) => match.item.category === "workflow" && !match.item.shipped));
});

test("the new suggestions are reachable by their keywords", () => {
  assert.equal(
    matchBacklog({ title: "keep the speaker in frame when cropping to vertical" })[0].item.id,
    "smart-crop",
  );
  assert.equal(matchBacklog({ title: "transcribe with whisper when there are no subtitles" })[0].item.id, "local-transcription");
  assert.equal(matchBacklog({ title: "score the hook of the first seconds" })[0].item.id, "hook-score");
});

test("ideaPrompt carries the idea, its mixes and the checks to run", () => {
  const prompt = ideaPrompt({
    title: "Weekly digest",
    notes: "Send the best Short of the week by e-mail.",
    category: "workflow",
    impact: "medium",
    mixes: [{ id: "1", title: "Notifications", rationale: "Telegram or e-mail alerts.", source: "backlog" }],
  });
  assert.match(prompt, /Idea: Weekly digest/);
  assert.match(prompt, /Send the best Short of the week by e-mail\./);
  assert.match(prompt, /Notifications: Telegram or e-mail alerts\./);
  assert.match(prompt, /npm run lint/);
  assert.match(prompt, /npm test/);
});

test("ideasToMarkdown groups the ideas by status", () => {
  const ideas: Idea[] = [
    {
      id: "1",
      title: "Weekly digest",
      notes: "Send the best Short of the week.",
      category: "workflow",
      impact: "medium",
      status: "inbox",
      source: "user",
      mixes: [{ id: "m1", title: "Notifications", rationale: "Telegram alerts.", source: "backlog" }],
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
    },
    {
      id: "2",
      title: "Hook score",
      notes: "",
      category: "content",
      impact: "high",
      status: "planned",
      source: "backlog",
      backlogId: "hook-score",
      mixes: [],
      createdAt: "2026-12-02T00:00:00.000Z",
      updatedAt: "2026-12-02T00:00:00.000Z",
    },
  ];
  const markdown = ideasToMarkdown(ideas, "2026-12-04T10:00:00.000Z");
  assert.match(markdown, /^# Maqass ideas\n\n_Exported 2026-12-04_/);
  assert.match(markdown, /## Inbox \(1\)\n\n### Weekly digest/);
  assert.match(markdown, /- Category: Workflow\n- Impact: medium/);
  assert.match(markdown, /Mixed with:\n\n- Notifications: Telegram alerts\. \(suggestion\)/);
  assert.match(markdown, /## Planned \(1\)\n\n### Hook score/);
  assert.ok(!markdown.includes("## Done"));
  assert.ok(markdown.endsWith("\n"));
});

test("ideaPrompt works without notes or mixes", () => {
  const prompt = ideaPrompt({ title: "Dark mode", notes: "", category: "other", impact: "low", mixes: [] });
  assert.match(prompt, /Idea: Dark mode/);
  assert.ok(!prompt.includes("Suggestions to mix in"));
  assert.ok(!prompt.includes("Details:"));
});
