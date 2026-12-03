import { NextResponse, type NextRequest } from "next/server";
import { listModels, normalizeBaseUrl } from "@/lib/ai";
import { aiErrorResponse, findConnection } from "@/lib/ai-server";
import type { AiConnection, AiProviderKind } from "@/lib/types";

export const dynamic = "force-dynamic";

const KINDS: AiProviderKind[] = ["openai", "anthropic", "gemini"];

/** GET /api/ai/models?id=<connection id> — model ids offered by the provider. */
export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id") ?? "";
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
  try {
    const connection = await findConnection(id);
    if (!connection) {
      return NextResponse.json({ error: "Connection not found" }, { status: 404 });
    }
    const models = await listModels(connection);
    return NextResponse.json({ models });
  } catch (error) {
    return aiErrorResponse(error);
  }
}

/**
 * POST { "id"?, "kind"?, "baseUrl"?, "apiKey"? } — lists models for a form that
 * is not saved yet. With an id, the stored key is used when none is given.
 */
export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  try {
    const stored =
      typeof body.id === "string" && body.id ? await findConnection(body.id) : null;
    const kind = KINDS.includes(body.kind as AiProviderKind)
      ? (body.kind as AiProviderKind)
      : (stored?.kind ?? "openai");
    const baseUrl = normalizeBaseUrl(
      kind,
      typeof body.baseUrl === "string" && body.baseUrl.trim()
        ? body.baseUrl
        : (stored?.baseUrl ?? ""),
    );
    const apiKey =
      typeof body.apiKey === "string" && body.apiKey.trim()
        ? body.apiKey.trim()
        : (stored?.apiKey ?? "");
    const connection: AiConnection = {
      id: stored?.id ?? "draft",
      name: stored?.name ?? "Draft",
      kind,
      baseUrl,
      model: stored?.model ?? "",
      apiKey,
      createdAt: stored?.createdAt ?? "",
    };
    const models = await listModels(connection);
    return NextResponse.json({ models });
  } catch (error) {
    return aiErrorResponse(error);
  }
}
