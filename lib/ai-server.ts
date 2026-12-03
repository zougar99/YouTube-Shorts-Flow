import { NextResponse } from "next/server";
import { AiError } from "./ai";
import { envAiConnection, getAiSettings } from "./store";
import type { AiConnection } from "./types";

/** Server-side helpers shared by the /api/ai/* routes. */

const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 20;
const hits = new Map<string, { count: number; resetAt: number }>();

/** Simple per-process rate limit: protects the API key from runaway loops. */
export function assertAiRateLimit(key = "global"): void {
  const now = Date.now();
  const record = hits.get(key);
  if (record && record.resetAt > now) {
    if (record.count >= MAX_PER_WINDOW) {
      throw new AiError("Too many AI requests. Wait a minute and try again.", 429);
    }
    record.count += 1;
    return;
  }
  hits.set(key, { count: 1, resetAt: now + WINDOW_MS });
}

/** Resolves a connection id ("env" or a stored id). */
export async function findConnection(id: string): Promise<AiConnection | null> {
  if (id === "env") return envAiConnection();
  const settings = await getAiSettings();
  return settings.connections.find((connection) => connection.id === id) ?? null;
}

/** Maps provider / validation errors to an HTTP response without leaking keys. */
export function aiErrorResponse(error: unknown): NextResponse {
  if (error instanceof AiError) {
    const upstream = error.status ?? 0;
    const status = upstream === 429 ? 429 : upstream >= 500 ? 502 : 400;
    return NextResponse.json({ error: error.message }, { status });
  }
  return NextResponse.json(
    { error: error instanceof Error ? error.message : "Unexpected error" },
    { status: 500 },
  );
}
