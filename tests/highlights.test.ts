import assert from "node:assert/strict";
import { test } from "node:test";
import { demoRetention, findHighlights } from "../lib/highlights";
import type { RetentionPoint } from "../lib/types";

function curve(values: number[]): RetentionPoint[] {
  return values.map((watchRatio, index) => ({
    ratio: index / (values.length - 1),
    watchRatio,
    relative: 1,
  }));
}

test("findHighlights picks the windows with the best retention", () => {
  const points = curve([0.9, 0.8, 0.3, 0.3, 0.3, 0.3, 0.85, 0.8, 0.75, 0.3, 0.3]);
  const highlights = findHighlights(points, 110, { lengthSec: 20, count: 1 });
  assert.equal(highlights.length, 1);
  // The intro (0.9, 0.8) is skipped; the strong window at 66 s wins.
  assert.equal(highlights[0].startSec, 66);
  assert.equal(highlights[0].endSec, 86);
  assert.ok(highlights[0].score > 0.8);
  assert.ok(highlights[0].lift > 0);
});

test("findHighlights skips the intro of a long video", () => {
  const points = curve(Array.from({ length: 101 }, (_, index) => (index < 10 ? 1 : 0.4)));
  const highlights = findHighlights(points, 1000, { lengthSec: 50, count: 3 });
  assert.ok(highlights.length > 0);
  assert.ok(highlights[0].startSec >= 50);
});

test("findHighlights ranks by relative performance too", () => {
  const points: RetentionPoint[] = Array.from({ length: 21 }, (_, index) => ({
    ratio: index / 20,
    watchRatio: 0.6,
    relative: index >= 5 && index <= 9 ? 1.4 : 0.9,
  }));
  const [best] = findHighlights(points, 200, { lengthSec: 50, count: 1 });
  // Same watch ratio everywhere: the window that beats similar videos wins.
  assert.equal(best.startSec, 50);
});

test("findHighlights never returns overlapping windows", () => {
  const highlights = findHighlights(demoRetention("demo0000001", 600), 600, {
    lengthSec: 45,
    count: 5,
  });
  assert.ok(highlights.length > 1);
  for (let index = 0; index < highlights.length - 1; index += 1) {
    assert.ok(highlights[index].endSec <= highlights[index + 1].startSec);
  }
});

test("findHighlights clamps the length to the duration and the limits", () => {
  const points = curve(Array.from({ length: 50 }, () => 0.5));
  const [short] = findHighlights(points, 20, { lengthSec: 500 });
  assert.ok(short.endSec <= 20);
  const [minimum] = findHighlights(points, 200, { lengthSec: 1 });
  assert.ok(Math.abs(minimum.endSec - minimum.startSec - 10) < 1e-9);
});

test("findHighlights returns nothing without data", () => {
  assert.deepEqual(findHighlights([], 600), []);
  assert.deepEqual(findHighlights(curve([0.5]), 600), []);
});

test("findHighlights sorts the results by start time", () => {
  const highlights = findHighlights(demoRetention("abc", 900), 900, { lengthSec: 30, count: 3 });
  const starts = highlights.map((highlight) => highlight.startSec);
  assert.deepEqual(starts, [...starts].sort((a, b) => a - b));
});

test("demoRetention is deterministic", () => {
  assert.deepEqual(demoRetention("video1"), demoRetention("video1"));
  assert.notDeepEqual(demoRetention("video1"), demoRetention("video2"));
  assert.equal(demoRetention("video1").length, 100);
});
