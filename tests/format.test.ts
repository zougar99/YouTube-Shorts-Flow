import assert from "node:assert/strict";
import test from "node:test";
import {
  formatBytes,
  formatCount,
  formatDuration,
  parseIsoDuration,
  parseTags,
  parseTimecode,
  toLocalInputValue,
  zonedParts,
} from "../lib/format";

test("formatDuration", () => {
  assert.equal(formatDuration(0), "0:00");
  assert.equal(formatDuration(9), "0:09");
  assert.equal(formatDuration(83), "1:23");
  assert.equal(formatDuration(3723), "1:02:03");
  assert.equal(formatDuration(-5), "0:00");
});

test("parseTimecode", () => {
  assert.equal(parseTimecode("83"), 83);
  assert.equal(parseTimecode("1:23"), 83);
  assert.equal(parseTimecode("1:02:03"), 3723);
  assert.equal(parseTimecode("0:45.5"), 45.5);
  assert.equal(parseTimecode(""), null);
  assert.equal(parseTimecode("abc"), null);
  assert.equal(parseTimecode("1:2:3:4"), null);
  assert.equal(parseTimecode("-5"), null);
});

test("parseIsoDuration", () => {
  assert.equal(parseIsoDuration("PT45S"), 45);
  assert.equal(parseIsoDuration("PT1M30S"), 90);
  assert.equal(parseIsoDuration("PT1H2M3S"), 3723);
  assert.equal(parseIsoDuration("PT0S"), 0);
  assert.equal(parseIsoDuration("nope"), 0);
});

test("formatCount", () => {
  assert.equal(formatCount(999), "999");
  assert.equal(formatCount(1_500), "1.5K");
  assert.equal(formatCount(48_200), "48.2K");
  assert.equal(formatCount(1_250_000), "1.3M");
  assert.equal(formatCount(2_000_000_000), "2B");
});

test("formatBytes", () => {
  assert.equal(formatBytes(512), "512 B");
  assert.equal(formatBytes(2048), "2.0 KB");
  assert.equal(formatBytes(5 * 1024 * 1024), "5.0 MB");
});

test("parseTags", () => {
  assert.deepEqual(parseTags("#editing, workflow  tips"), ["editing", "workflow", "tips"]);
  assert.deepEqual(parseTags(""), []);
  assert.equal(parseTags("a b c d e f g h i j k l m n o p q r").length, 15);
});

test("zonedParts and toLocalInputValue use the requested time zone", () => {
  const date = new Date("2026-12-03T11:30:00.000Z");
  assert.deepEqual(zonedParts(date, "UTC"), {
    year: 2026,
    month: 12,
    day: 3,
    hour: 11,
    minute: 30,
    second: 0,
  });
  assert.equal(toLocalInputValue(date.toISOString(), "Europe/Paris"), "2026-12-03T12:30");
});
