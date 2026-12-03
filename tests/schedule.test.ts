import assert from "node:assert/strict";
import test from "node:test";
import {
  addDaysToKey,
  isTooClose,
  isValidTimeZone,
  isWithinPostHours,
  localDayKey,
  nextPostSlot,
  parsePostHours,
  publishedCountForDay,
  startOfWeekKey,
  tzOffsetMs,
  zonedTimeToUtc,
} from "../lib/schedule";

test("tzOffsetMs", () => {
  assert.equal(tzOffsetMs(new Date("2026-12-03T12:00:00Z"), "UTC"), 0);
  assert.equal(tzOffsetMs(new Date("2026-12-03T12:00:00Z"), "Europe/Paris"), 3_600_000);
  assert.equal(tzOffsetMs(new Date("2026-07-01T12:00:00Z"), "Europe/Paris"), 7_200_000);
});

test("zonedTimeToUtc", () => {
  assert.equal(zonedTimeToUtc(2026, 12, 3, 12, 0, "UTC").toISOString(), "2026-12-03T12:00:00.000Z");
  assert.equal(
    zonedTimeToUtc(2026, 12, 3, 12, 0, "Europe/Paris").toISOString(),
    "2026-12-03T11:00:00.000Z",
  );
  assert.equal(
    zonedTimeToUtc(2026, 7, 1, 12, 0, "Europe/Paris").toISOString(),
    "2026-07-01T10:00:00.000Z",
  );
});

test("localDayKey", () => {
  // 23:30 UTC is already the next day in Paris (UTC+1).
  assert.equal(localDayKey(new Date("2026-12-03T23:30:00Z"), "UTC"), "2026-12-03");
  assert.equal(localDayKey(new Date("2026-12-03T23:30:00Z"), "Europe/Paris"), "2026-12-04");
});

test("parsePostHours", () => {
  assert.deepEqual(parsePostHours("18, 9,12, 9, 25, x"), [9, 12, 18]);
  assert.deepEqual(parsePostHours(""), []);
});

test("isValidTimeZone", () => {
  assert.equal(isValidTimeZone("Africa/Casablanca"), true);
  assert.equal(isValidTimeZone("Not/AZone"), false);
});

test("isWithinPostHours", () => {
  const date = new Date("2026-12-03T11:30:00Z");
  assert.equal(isWithinPostHours(date, [9, 12, 18], "UTC"), false);
  assert.equal(isWithinPostHours(date, [9, 11, 18], "UTC"), true);
  assert.equal(isWithinPostHours(date, [12], "Europe/Paris"), true);
  assert.equal(isWithinPostHours(date, [], "UTC"), true);
});

test("nextPostSlot picks the next allowed hour", () => {
  const from = new Date("2026-12-03T10:30:00Z");
  assert.equal(nextPostSlot(from, [9, 12, 18], "UTC")?.toISOString(), "2026-12-03T12:00:00.000Z");
  assert.equal(
    nextPostSlot(new Date("2026-12-03T19:00:00Z"), [9, 12, 18], "UTC")?.toISOString(),
    "2026-12-04T09:00:00.000Z",
  );
  assert.equal(nextPostSlot(from, [], "UTC"), null);
});

test("nextPostSlot skips slots that are too close to a taken one", () => {
  const from = new Date("2026-12-03T10:30:00Z");
  const taken = [new Date("2026-12-03T12:00:00Z")];
  assert.equal(
    nextPostSlot(from, [9, 12, 18], "UTC", taken, 30)?.toISOString(),
    "2026-12-03T18:00:00.000Z",
  );
  // A gap of 0 means taken slots are ignored.
  assert.equal(
    nextPostSlot(from, [9, 12, 18], "UTC", taken, 0)?.toISOString(),
    "2026-12-03T12:00:00.000Z",
  );
});

test("week helpers", () => {
  // 2026-12-03 is a Thursday, so the week starts on Monday 2026-11-30.
  assert.equal(startOfWeekKey(new Date("2026-12-03T12:00:00Z"), "UTC"), "2026-11-30");
  assert.equal(startOfWeekKey(new Date("2026-12-06T12:00:00Z"), "UTC"), "2026-11-30");
  assert.equal(addDaysToKey("2026-11-30", 7), "2026-12-07");
  assert.equal(addDaysToKey("2026-12-31", 1), "2027-01-01");
});

test("publishedCountForDay", () => {
  const plans = [
    { published: { publishedAt: "2026-12-03T08:00:00Z" } },
    { published: { publishedAt: "2026-12-03T23:30:00Z" } },
    { published: { publishedAt: "2026-12-04T08:00:00Z" } },
    {},
  ];
  assert.equal(publishedCountForDay(plans, "2026-12-03", "UTC"), 2);
  // 23:30 UTC on the 3rd is already the 4th in Paris (UTC+1).
  assert.equal(publishedCountForDay(plans, "2026-12-04", "Europe/Paris"), 2);
});

test("isTooClose", () => {
  const now = new Date("2026-12-03T12:00:00Z");
  const earlier = new Date("2026-12-03T11:45:00Z");
  const later = new Date("2026-12-03T12:20:00Z");
  const far = new Date("2026-12-03T15:00:00Z");

  // A gap of 0 disables the check.
  assert.equal(isTooClose(now, [earlier], 0), false);
  assert.equal(isTooClose(now, [earlier], 30), true);
  assert.equal(isTooClose(now, [later], 30), true);
  assert.equal(isTooClose(now, [far], 30), false);
  assert.equal(isTooClose(now, [], 30), false);
  // The plan's own slot is ignored.
  assert.equal(isTooClose(now, [now], 30, now), false);
  assert.equal(isTooClose(now, [now, earlier], 30, now), true);
  // Exactly at the gap boundary is allowed.
  assert.equal(isTooClose(now, [new Date("2026-12-03T11:30:00Z")], 30), false);
});
