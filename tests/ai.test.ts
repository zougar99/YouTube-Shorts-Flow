import assert from "node:assert/strict";
import { test } from "node:test";
import { extractJson, maskKey, normalizeBaseUrl, publicConnection } from "../lib/ai";
import type { AiConnection } from "../lib/types";

test("normalizeBaseUrl trims, removes endpoints and adds the version", () => {
  assert.equal(normalizeBaseUrl("openai", " https://api.openai.com/v1/ "), "https://api.openai.com/v1");
  assert.equal(
    normalizeBaseUrl("openai", "https://api.openai.com/v1/chat/completions"),
    "https://api.openai.com/v1",
  );
  assert.equal(normalizeBaseUrl("openai", "https://example.com"), "https://example.com/v1");
  assert.equal(normalizeBaseUrl("gemini", "https://example.com"), "https://example.com/v1beta");
  assert.equal(
    normalizeBaseUrl("anthropic", "https://api.anthropic.com/v1/messages"),
    "https://api.anthropic.com/v1",
  );
  assert.equal(normalizeBaseUrl("openai", ""), "https://api.openai.com/v1");
});

test("normalizeBaseUrl rejects invalid URLs", () => {
  assert.throws(() => normalizeBaseUrl("openai", "not a url"));
  assert.throws(() => normalizeBaseUrl("openai", "ftp://example.com"));
});

test("maskKey never returns the full key", () => {
  assert.equal(maskKey(""), "");
  assert.equal(maskKey("sk-1234567890abcdef"), "sk-1…cdef");
  assert.equal(maskKey("short"), "•••••");
  assert.ok(!maskKey("sk-1234567890abcdef").includes("1234567890"));
});

test("publicConnection hides the key", () => {
  const connection: AiConnection = {
    id: "1",
    name: "Test",
    kind: "openai",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-5.4-mini",
    apiKey: "sk-secret-value-1234",
    createdAt: "2026-01-01T00:00:00.000Z",
  };
  const shared = publicConnection(connection);
  assert.equal(shared.hasKey, true);
  assert.equal(shared.maskedKey, "sk-s…1234");
  assert.ok(!JSON.stringify(shared).includes("sk-secret-value-1234"));
});

test("extractJson reads plain JSON", () => {
  assert.deepEqual(extractJson('{"a":1}'), { a: 1 });
  assert.deepEqual(extractJson("[1,2]"), [1, 2]);
});

test("extractJson reads JSON inside code fences and prose", () => {
  assert.deepEqual(extractJson('```json\n{"titles":["a"]}\n```'), { titles: ["a"] });
  assert.deepEqual(extractJson('Sure! {"ok": true} — hope that helps'), { ok: true });
});

test("extractJson handles braces inside strings", () => {
  assert.deepEqual(extractJson('prefix {"text":"a } b","n":2} suffix'), { text: "a } b", n: 2 });
});

test("extractJson throws when there is no JSON", () => {
  assert.throws(() => extractJson("I cannot answer that."));
});
