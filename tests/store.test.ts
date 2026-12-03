import assert from "node:assert/strict";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "shorts-flow-test-"));
process.env.DATA_DIR = dataDir;

// Imported lazily so DATA_DIR is set before lib/env.ts is evaluated.
const loadStore = () => import("../lib/store");

const basePlan = {
  source: { type: "youtube" as const, videoId: "dQw4w9WgXcQ", title: "Source" },
  clip: {
    startSec: 0,
    endSec: 30,
    fit: "crop" as const,
    title: "Clip",
    description: "",
    tags: [],
    privacy: "private" as const,
    caption: "",
  },
  rightsConfirmed: true,
  scheduledAt: null,
};

test("plans: create, read, update, delete", async () => {
  const store = await loadStore();
  const plan = await store.createPlan(basePlan);
  assert.equal(plan.status, "draft");
  assert.equal((await store.listPlans()).length, 1);

  const updated = await store.updatePlan(plan.id, (current) => {
    current.status = "approved";
  });
  assert.equal(updated?.status, "approved");
  assert.equal((await store.getPlan(plan.id))?.status, "approved");

  await store.appendPlanLog(plan.id, "info", "hello");
  assert.equal((await store.getPlan(plan.id))?.logs.at(-1)?.message, "hello");

  assert.equal(await store.deletePlan(plan.id), true);
  assert.equal(await store.deletePlan(plan.id), false);
  assert.equal((await store.listPlans()).length, 0);
});

test("plans: concurrent updates are serialized", async () => {
  const store = await loadStore();
  const plan = await store.createPlan(basePlan);
  await Promise.all(
    Array.from({ length: 25 }, (_, index) =>
      store.updatePlan(plan.id, (current) => {
        current.logs.push({ at: new Date().toISOString(), level: "info", message: `log ${index}` });
      }),
    ),
  );
  const final = await store.getPlan(plan.id);
  // One creation log + 25 update logs: nothing was lost to a race.
  assert.equal(final?.logs.length, 26);
  await store.deletePlan(plan.id);
});

test("settings: defaults are merged with stored values", async () => {
  const store = await loadStore();
  const defaults = await store.getSettings();
  assert.equal(defaults.scheduler.enabled, false);

  const updated = await store.updateSettings({
    scheduler: { ...defaults.scheduler, enabled: true, dailyPostLimit: 7 },
  });
  assert.equal(updated.scheduler.enabled, true);
  assert.equal(updated.scheduler.dailyPostLimit, 7);

  const reread = await store.getSettings();
  assert.equal(reread.scheduler.enabled, true);
  assert.equal(reread.defaults.privacy, defaults.defaults.privacy);
});

test("tokens: merge keeps the refresh token when it is not returned again", async () => {
  const store = await loadStore();
  await store.saveTokens({ access_token: "a1", refresh_token: "r1", expiry_date: 1 });
  await store.saveTokens({ access_token: "a2", expiry_date: 2 });
  const tokens = await store.getTokens();
  assert.equal(tokens?.access_token, "a2");
  assert.equal(tokens?.refresh_token, "r1");

  await store.clearTokens();
  assert.equal(await store.getTokens(), null);
});

test("activity: newest first, capped", async () => {
  const store = await loadStore();
  await store.clearActivity();
  for (let index = 0; index < 5; index += 1) {
    await store.appendActivity({ level: "info", message: `entry ${index}` });
  }
  const activity = await store.listActivity(3);
  assert.equal(activity.length, 3);
  assert.equal(activity[0].message, "entry 4");
});

test.after(async () => {
  await fsp.rm(dataDir, { recursive: true, force: true });
});
