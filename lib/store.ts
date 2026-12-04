import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { resolveCaptionSettings } from "./captions";
import { env, systemTimeZone } from "./env";
import type {
  ActivityEntry,
  AgentRun,
  AiConnection,
  AiProviderKind,
  AiSettings,
  ClipPlan,
  Idea,
  LogLevel,
  PlanClip,
  PlanSource,
  Settings,
} from "./types";

/**
 * Tiny file-based store. Everything lives under DATA_DIR (default ./.data):
 *
 *   tokens.json    OAuth credentials
 *   settings.json  scheduler + defaults + caption style
 *   plans.json     clip plans
 *   activity.json  activity feed
 *   ai.json        AI provider connections (API keys)
 *   ideas.json     the user's ideas and their mixes
 *   agent-runs.json  history of the dev agent
 *   work/<planId>/ downloaded sources, rendered clips, posters
 *
 * Writes are serialized per file (in-process mutex) and atomic (temp + rename).
 * This is designed for a single self-hosted Node process.
 */

export interface StoredTokens {
  access_token?: string | null;
  refresh_token?: string | null;
  scope?: string;
  token_type?: string | null;
  expiry_date?: number | null;
}

export interface PlanInput {
  source: PlanSource;
  clip: PlanClip;
  rightsConfirmed: boolean;
  scheduledAt: string | null;
  demo?: boolean;
}

const locks = new Map<string, Promise<unknown>>();

function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const previous = locks.get(key) ?? Promise.resolve();
  const next = previous.then(fn, fn);
  locks.set(
    key,
    next.catch(() => undefined),
  );
  return next;
}

export function dataPath(...segments: string[]): string {
  return path.join(env.dataDir, ...segments);
}

export function planWorkDir(planId: string): string {
  return dataPath("work", planId);
}

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    const raw = await fs.readFile(file, "utf8");
    return JSON.parse(raw) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return fallback;
    throw error;
  }
}

async function writeJson(file: string, data: unknown): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, `${JSON.stringify(data, null, 2)}\n`, "utf8");
  await fs.rename(tmp, file);
}

/* -------------------------------------------------------------------------- */
/* Plans                                                                      */
/* -------------------------------------------------------------------------- */

const PLANS_FILE = () => dataPath("plans.json");

export async function listPlans(): Promise<ClipPlan[]> {
  const plans = await readJson<ClipPlan[]>(PLANS_FILE(), []);
  return plans.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getPlan(id: string): Promise<ClipPlan | null> {
  const plans = await readJson<ClipPlan[]>(PLANS_FILE(), []);
  return plans.find((plan) => plan.id === id) ?? null;
}

export async function createPlan(input: PlanInput): Promise<ClipPlan> {
  return withLock("plans", async () => {
    const now = new Date().toISOString();
    const plan: ClipPlan = {
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
      source: input.source,
      clip: input.clip,
      rightsConfirmed: input.rightsConfirmed,
      status: "draft",
      scheduledAt: input.scheduledAt,
      logs: [{ at: now, level: "info", message: "Plan created" }],
      ...(input.demo ? { demo: true } : {}),
    };
    const plans = await readJson<ClipPlan[]>(PLANS_FILE(), []);
    plans.push(plan);
    await writeJson(PLANS_FILE(), plans);
    return plan;
  });
}

/**
 * Read-modify-write of a single plan, serialized with all other plan writes.
 * Returns the updated plan, or null when it does not exist.
 */
export async function updatePlan(
  id: string,
  mutate: (plan: ClipPlan) => void,
): Promise<ClipPlan | null> {
  return withLock("plans", async () => {
    const plans = await readJson<ClipPlan[]>(PLANS_FILE(), []);
    const plan = plans.find((candidate) => candidate.id === id);
    if (!plan) return null;
    mutate(plan);
    plan.updatedAt = new Date().toISOString();
    await writeJson(PLANS_FILE(), plans);
    return plan;
  });
}

export async function appendPlanLog(
  id: string,
  level: LogLevel,
  message: string,
): Promise<ClipPlan | null> {
  return updatePlan(id, (plan) => {
    plan.logs.push({ at: new Date().toISOString(), level, message });
    if (plan.logs.length > 80) plan.logs.splice(0, plan.logs.length - 80);
  });
}

export async function deletePlan(id: string): Promise<boolean> {
  const deleted = await withLock("plans", async () => {
    const plans = await readJson<ClipPlan[]>(PLANS_FILE(), []);
    const remaining = plans.filter((plan) => plan.id !== id);
    if (remaining.length === plans.length) return false;
    await writeJson(PLANS_FILE(), remaining);
    return true;
  });
  if (deleted) {
    await fs.rm(planWorkDir(id), { recursive: true, force: true });
  }
  return deleted;
}

export async function replacePlans(plans: ClipPlan[]): Promise<void> {
  await withLock("plans", async () => {
    await writeJson(PLANS_FILE(), plans);
  });
}

/* -------------------------------------------------------------------------- */
/* Settings                                                                   */
/* -------------------------------------------------------------------------- */

const SETTINGS_FILE = () => dataPath("settings.json");

export function defaultSettings(): Settings {
  return {
    scheduler: {
      enabled: false,
      dailyPostLimit: env.dailyPostLimit,
      postHours: env.postHours,
      timezone: env.timezone,
      minGapMinutes: 30,
    },
    defaults: {
      privacy: "private",
      clipSeconds: 45,
      fit: "crop",
    },
    captions: resolveCaptionSettings(),
    channelId: env.youtubeChannelId,
  };
}

export async function getSettings(): Promise<Settings> {
  const defaults = defaultSettings();
  const stored = await readJson<Partial<Settings>>(SETTINGS_FILE(), {});
  const timezone = stored.scheduler?.timezone;
  return {
    scheduler: {
      ...defaults.scheduler,
      ...stored.scheduler,
      timezone: timezone && timezone.length > 0 ? timezone : defaults.scheduler.timezone,
    },
    defaults: { ...defaults.defaults, ...stored.defaults },
    captions: resolveCaptionSettings(stored.captions),
    channelId: stored.channelId ?? defaults.channelId,
  };
}

export async function updateSettings(patch: Partial<Settings>): Promise<Settings> {
  return withLock("settings", async () => {
    const current = await getSettings();
    const next: Settings = {
      scheduler: { ...current.scheduler, ...patch.scheduler },
      defaults: { ...current.defaults, ...patch.defaults },
      captions: resolveCaptionSettings({ ...current.captions, ...patch.captions }),
      channelId: patch.channelId ?? current.channelId,
    };
    if (!next.scheduler.timezone) next.scheduler.timezone = systemTimeZone();
    await writeJson(SETTINGS_FILE(), next);
    return next;
  });
}

/* -------------------------------------------------------------------------- */
/* OAuth tokens                                                               */
/* -------------------------------------------------------------------------- */

const TOKENS_FILE = () => dataPath("tokens.json");

export async function getTokens(): Promise<StoredTokens | null> {
  return readJson<StoredTokens | null>(TOKENS_FILE(), null);
}

export async function saveTokens(tokens: StoredTokens): Promise<void> {
  await withLock("tokens", async () => {
    const current = await readJson<StoredTokens | null>(TOKENS_FILE(), null);
    const merged: StoredTokens = { ...(current ?? {}) };
    for (const [key, value] of Object.entries(tokens)) {
      if (value !== undefined) {
        (merged as Record<string, unknown>)[key] = value;
      }
    }
    await writeJson(TOKENS_FILE(), merged);
  });
}

export async function clearTokens(): Promise<void> {
  await withLock("tokens", async () => {
    await fs.rm(TOKENS_FILE(), { force: true });
  });
}

/* -------------------------------------------------------------------------- */
/* Activity feed                                                              */
/* -------------------------------------------------------------------------- */

const ACTIVITY_FILE = () => dataPath("activity.json");
const ACTIVITY_LIMIT = 200;

export async function listActivity(limit = 30): Promise<ActivityEntry[]> {
  const entries = await readJson<ActivityEntry[]>(ACTIVITY_FILE(), []);
  return entries.slice(-limit).reverse();
}

export async function appendActivity(input: {
  level: LogLevel;
  message: string;
  planId?: string;
}): Promise<void> {
  await withLock("activity", async () => {
    const entries = await readJson<ActivityEntry[]>(ACTIVITY_FILE(), []);
    entries.push({
      id: randomUUID(),
      at: new Date().toISOString(),
      level: input.level,
      message: input.message,
      ...(input.planId ? { planId: input.planId } : {}),
    });
    await writeJson(ACTIVITY_FILE(), entries.slice(-ACTIVITY_LIMIT));
  });
}

export async function clearActivity(): Promise<void> {
  await withLock("activity", async () => {
    await writeJson(ACTIVITY_FILE(), []);
  });
}

/* -------------------------------------------------------------------------- */
/* AI connections                                                             */
/* -------------------------------------------------------------------------- */

const AI_FILE = () => dataPath("ai.json");

const AI_KINDS: AiProviderKind[] = ["openai", "anthropic", "gemini"];

export async function getAiSettings(): Promise<AiSettings> {
  const stored = await readJson<Partial<AiSettings>>(AI_FILE(), {});
  const connections = Array.isArray(stored.connections) ? stored.connections : [];
  return { activeId: stored.activeId ?? null, connections };
}

/** Connection built from AI_KIND / AI_BASE_URL / AI_API_KEY / AI_MODEL, if any. */
export function envAiConnection(): AiConnection | null {
  if (!env.aiBaseUrl && !env.aiApiKey) return null;
  const kind = AI_KINDS.includes(env.aiKind as AiProviderKind)
    ? (env.aiKind as AiProviderKind)
    : "openai";
  return {
    id: "env",
    name: "Environment (.env)",
    kind,
    baseUrl: env.aiBaseUrl,
    model: env.aiModel,
    apiKey: env.aiApiKey,
    createdAt: "",
    fromEnv: true,
  };
}

export interface AiConnectionInput {
  id?: string;
  name: string;
  kind: AiProviderKind;
  baseUrl: string;
  model: string;
  /** Omitted or empty when editing: the stored key is kept. */
  apiKey?: string;
  activate?: boolean;
}

/** Creates or updates a connection. Returns the stored connection. */
export async function saveAiConnection(input: AiConnectionInput): Promise<AiConnection> {
  return withLock("ai", async () => {
    const settings = await getAiSettings();
    const now = new Date().toISOString();
    let connection = input.id
      ? settings.connections.find((candidate) => candidate.id === input.id)
      : undefined;

    if (connection) {
      const changed =
        connection.kind !== input.kind ||
        connection.baseUrl !== input.baseUrl ||
        connection.model !== input.model ||
        Boolean(input.apiKey);
      connection.name = input.name;
      connection.kind = input.kind;
      connection.baseUrl = input.baseUrl;
      connection.model = input.model;
      if (input.apiKey) connection.apiKey = input.apiKey;
      if (changed) {
        connection.lastTestedAt = undefined;
        connection.lastTestOk = undefined;
        connection.lastError = undefined;
      }
    } else {
      connection = {
        id: randomUUID(),
        name: input.name,
        kind: input.kind,
        baseUrl: input.baseUrl,
        model: input.model,
        apiKey: input.apiKey ?? "",
        createdAt: now,
      };
      settings.connections.push(connection);
    }

    if (input.activate || !settings.activeId) settings.activeId = connection.id;
    await writeJson(AI_FILE(), settings);
    return connection;
  });
}

export async function deleteAiConnection(id: string): Promise<boolean> {
  return withLock("ai", async () => {
    const settings = await getAiSettings();
    const remaining = settings.connections.filter((connection) => connection.id !== id);
    if (remaining.length === settings.connections.length) return false;
    if (settings.activeId === id) settings.activeId = remaining[0]?.id ?? null;
    await writeJson(AI_FILE(), { ...settings, connections: remaining });
    return true;
  });
}

export async function setActiveAiConnection(id: string | null): Promise<void> {
  await withLock("ai", async () => {
    const settings = await getAiSettings();
    const next = id && settings.connections.some((connection) => connection.id === id) ? id : null;
    await writeJson(AI_FILE(), { ...settings, activeId: next });
  });
}

export async function markAiConnectionTest(
  id: string,
  ok: boolean,
  error?: string,
): Promise<void> {
  await withLock("ai", async () => {
    const settings = await getAiSettings();
    const connection = settings.connections.find((candidate) => candidate.id === id);
    if (!connection) return;
    connection.lastTestedAt = new Date().toISOString();
    connection.lastTestOk = ok;
    connection.lastError = ok ? undefined : error;
    await writeJson(AI_FILE(), settings);
  });
}

/** The connection used for AI requests: the stored active one, else the environment. */
export async function getActiveAiConnection(): Promise<AiConnection | null> {
  const settings = await getAiSettings();
  const active = settings.connections.find((connection) => connection.id === settings.activeId);
  return active ?? settings.connections[0] ?? envAiConnection();
}

/* -------------------------------------------------------------------------- */
/* Dev agent runs                                                             */
/* -------------------------------------------------------------------------- */

const AGENT_RUNS_FILE = () => dataPath("agent-runs.json");
const AGENT_RUNS_LIMIT = 20;

export async function listAgentRuns(limit = AGENT_RUNS_LIMIT): Promise<AgentRun[]> {
  const runs = await readJson<AgentRun[]>(AGENT_RUNS_FILE(), []);
  return runs.slice(-limit).reverse();
}

export async function appendAgentRun(run: AgentRun): Promise<void> {
  await withLock("agent-runs", async () => {
    const runs = await readJson<AgentRun[]>(AGENT_RUNS_FILE(), []);
    runs.push(run);
    await writeJson(AGENT_RUNS_FILE(), runs.slice(-AGENT_RUNS_LIMIT));
  });
}

/* -------------------------------------------------------------------------- */
/* Ideas                                                                      */
/* -------------------------------------------------------------------------- */

const IDEAS_FILE = () => dataPath("ideas.json");

export interface IdeaInput {
  title: string;
  notes?: string;
  category: Idea["category"];
  impact: Idea["impact"];
  source?: Idea["source"];
  backlogId?: string;
}

export async function listIdeas(): Promise<Idea[]> {
  const ideas = await readJson<Idea[]>(IDEAS_FILE(), []);
  return ideas.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getIdea(id: string): Promise<Idea | null> {
  const ideas = await readJson<Idea[]>(IDEAS_FILE(), []);
  return ideas.find((idea) => idea.id === id) ?? null;
}

export async function createIdea(input: IdeaInput): Promise<Idea> {
  return withLock("ideas", async () => {
    const now = new Date().toISOString();
    const idea: Idea = {
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
      title: input.title,
      notes: input.notes ?? "",
      category: input.category,
      impact: input.impact,
      status: "inbox",
      source: input.source ?? "user",
      ...(input.backlogId ? { backlogId: input.backlogId } : {}),
      mixes: [],
    };
    const ideas = await readJson<Idea[]>(IDEAS_FILE(), []);
    ideas.push(idea);
    await writeJson(IDEAS_FILE(), ideas);
    return idea;
  });
}

/** Applies a partial update. Returns null when the idea does not exist. */
export async function updateIdea(
  id: string,
  patch: Partial<Omit<Idea, "id" | "createdAt">>,
): Promise<Idea | null> {
  return withLock("ideas", async () => {
    const ideas = await readJson<Idea[]>(IDEAS_FILE(), []);
    const idea = ideas.find((candidate) => candidate.id === id);
    if (!idea) return null;
    Object.assign(idea, patch, { updatedAt: new Date().toISOString() });
    await writeJson(IDEAS_FILE(), ideas);
    return idea;
  });
}

export async function deleteIdea(id: string): Promise<boolean> {
  return withLock("ideas", async () => {
    const ideas = await readJson<Idea[]>(IDEAS_FILE(), []);
    const remaining = ideas.filter((idea) => idea.id !== id);
    if (remaining.length === ideas.length) return false;
    await writeJson(IDEAS_FILE(), remaining);
    return true;
  });
}

/** Upserts plans by id (restore from a backup). Returns how many were written. */
export async function importPlans(incoming: ClipPlan[]): Promise<number> {
  return withLock("plans", async () => {
    const plans = await readJson<ClipPlan[]>(PLANS_FILE(), []);
    const byId = new Map(plans.map((plan) => [plan.id, plan]));
    for (const plan of incoming) byId.set(plan.id, plan);
    await writeJson(PLANS_FILE(), [...byId.values()]);
    return incoming.length;
  });
}

/** Upserts ideas by id (restore from a backup). Returns how many were written. */
export async function importIdeas(incoming: Idea[]): Promise<number> {
  return withLock("ideas", async () => {
    const ideas = await readJson<Idea[]>(IDEAS_FILE(), []);
    const byId = new Map(ideas.map((idea) => [idea.id, idea]));
    for (const idea of incoming) byId.set(idea.id, idea);
    await writeJson(IDEAS_FILE(), [...byId.values()]);
    return incoming.length;
  });
}
