import { NextResponse, type NextRequest } from "next/server";
import { AI_PRESETS, normalizeBaseUrl, publicConnection } from "@/lib/ai";
import { aiErrorResponse } from "@/lib/ai-server";
import { AI_LANGUAGES } from "@/lib/ai-skills";
import {
  deleteAiConnection,
  envAiConnection,
  getAiSettings,
  saveAiConnection,
  setActiveAiConnection,
  type AiConnectionInput,
} from "@/lib/store";
import type { AiProviderKind } from "@/lib/types";

export const dynamic = "force-dynamic";

const KINDS: AiProviderKind[] = ["openai", "anthropic", "gemini"];

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function parseConnection(
  body: unknown,
): { ok: true; value: AiConnectionInput } | { ok: false; error: string } {
  const input = asRecord(body);
  const kind = String(input.kind ?? "openai") as AiProviderKind;
  if (!KINDS.includes(kind)) {
    return { ok: false, error: "kind must be openai, anthropic or gemini" };
  }
  const name = String(input.name ?? "").trim().slice(0, 60) || "Connection";
  let baseUrl: string;
  try {
    baseUrl = normalizeBaseUrl(kind, String(input.baseUrl ?? ""));
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Invalid base URL" };
  }
  const model = String(input.model ?? "").trim().slice(0, 120);
  if (!model) return { ok: false, error: "A model is required" };
  const apiKey = typeof input.apiKey === "string" ? input.apiKey.trim() : undefined;
  return {
    ok: true,
    value: {
      id: typeof input.id === "string" ? input.id : undefined,
      name,
      kind,
      baseUrl,
      model,
      apiKey,
      activate: input.activate === true,
    },
  };
}

/** Lists the configured providers (keys are masked), the active one and the presets. */
export async function GET() {
  try {
    const settings = await getAiSettings();
    const envConnection = envAiConnection();
    return NextResponse.json({
      connections: settings.connections.map(publicConnection),
      activeId: settings.activeId,
      envConnection: envConnection ? publicConnection(envConnection) : null,
      presets: AI_PRESETS,
      languages: AI_LANGUAGES,
    });
  } catch (error) {
    return aiErrorResponse(error);
  }
}

/** Adds a connection. */
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = parseConnection(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  try {
    const connection = await saveAiConnection(parsed.value);
    return NextResponse.json({ connection: publicConnection(connection) }, { status: 201 });
  } catch (error) {
    return aiErrorResponse(error);
  }
}

/** Updates a connection, or activates one with { "action": "activate", "id" }. */
export async function PATCH(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const input = asRecord(body);
  const id = typeof input.id === "string" ? input.id : "";

  try {
    if (input.action === "activate") {
      await setActiveAiConnection(id || null);
      return NextResponse.json({ ok: true, activeId: id || null });
    }
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
    const parsed = parseConnection(body);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const connection = await saveAiConnection({ ...parsed.value, id });
    return NextResponse.json({ connection: publicConnection(connection) });
  } catch (error) {
    return aiErrorResponse(error);
  }
}

/** Removes a connection: /api/ai?id=… */
export async function DELETE(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id") ?? "";
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
  try {
    const deleted = await deleteAiConnection(id);
    if (!deleted) return NextResponse.json({ error: "Connection not found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return aiErrorResponse(error);
  }
}
