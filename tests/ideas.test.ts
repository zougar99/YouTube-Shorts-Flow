import assert from "node:assert/strict";
import { test } from "node:test";
import { BACKLOG, ideaPrompt, matchBacklog, mixIdeaLocally, tokenize } from "../lib/ideas";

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
  const mixes = mixIdeaLocally({ title: "Better captions with my own font and colours" });
  assert.ok(mixes.length > 0);
  assert.ok(mixes.every((mix) => mix.source === "backlog" && mix.id.startsWith("backlog:")));
  assert.deepEqual(
    mixes.map((mix) => mix.title),
    mixIdeaLocally({ title: "Better captions with my own font and colours" }).map((mix) => mix.title),
  );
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

test("ideaPrompt works without notes or mixes", () => {
  const prompt = ideaPrompt({ title: "Dark mode", notes: "", category: "other", impact: "low", mixes: [] });
  assert.match(prompt, /Idea: Dark mode/);
  assert.ok(!prompt.includes("Suggestions to mix in"));
  assert.ok(!prompt.includes("Details:"));
});
