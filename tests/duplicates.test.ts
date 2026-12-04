import assert from "node:assert/strict";
import { test } from "node:test";
import { findOverlaps, sameSource, type ExistingClip } from "../lib/duplicates";

const clip = (
  id: string,
  startSec: number,
  endSec: number,
  videoId = "abc",
  status: ExistingClip["status"] = "published",
): ExistingClip => ({
  id,
  source: { type: "youtube", videoId },
  clip: { startSec, endSec, title: `Clip ${id}` },
  status,
});

test("sameSource compares video ids and local paths", () => {
  assert.equal(sameSource({ type: "youtube", videoId: "a" }, { type: "youtube", videoId: "a" }), true);
  assert.equal(sameSource({ type: "youtube", videoId: "a" }, { type: "youtube", videoId: "b" }), false);
  assert.equal(sameSource({ type: "youtube", videoId: "a" }, { type: "youtube" }), false);
  assert.equal(sameSource({ type: "local", path: "/v/a.mp4" }, { type: "local", path: " /v/a.mp4 " }), true);
  assert.equal(sameSource({ type: "local", path: "/v/a.mp4" }, { type: "youtube", videoId: "a" }), false);
  assert.equal(sameSource({ type: "local" }, { type: "local", path: "" }), false);
});

test("findOverlaps reports clips of the same video that share time", () => {
  const plans = [clip("1", 10, 50), clip("2", 100, 140), clip("3", 10, 50, "other")];
  const overlaps = findOverlaps({ type: "youtube", videoId: "abc" }, 40, 70, plans);
  assert.deepEqual(overlaps.map((overlap) => overlap.id), ["1"]);
  assert.equal(overlaps[0].overlapSec, 10);
  assert.equal(overlaps[0].status, "published");
});

test("findOverlaps ignores touching ranges and tiny overlaps", () => {
  const plans = [clip("1", 10, 50), clip("2", 60, 90)];
  assert.deepEqual(findOverlaps({ type: "youtube", videoId: "abc" }, 50, 60, plans), []);
  assert.deepEqual(findOverlaps({ type: "youtube", videoId: "abc" }, 49.8, 60, plans), []);
  assert.equal(findOverlaps({ type: "youtube", videoId: "abc" }, 49, 60, plans).length, 1);
});

test("findOverlaps sorts by the largest overlap and can exclude a plan", () => {
  const plans = [clip("1", 0, 20), clip("2", 0, 45)];
  const overlaps = findOverlaps({ type: "youtube", videoId: "abc" }, 0, 45, plans);
  assert.deepEqual(overlaps.map((overlap) => overlap.id), ["2", "1"]);
  assert.deepEqual(
    findOverlaps({ type: "youtube", videoId: "abc" }, 0, 45, plans, { excludeId: "2" }).map((o) => o.id),
    ["1"],
  );
});

test("findOverlaps returns nothing for an empty range", () => {
  assert.deepEqual(findOverlaps({ type: "youtube", videoId: "abc" }, 30, 30, [clip("1", 0, 60)]), []);
  assert.deepEqual(findOverlaps({ type: "youtube", videoId: "abc" }, 60, 30, [clip("1", 0, 60)]), []);
});
