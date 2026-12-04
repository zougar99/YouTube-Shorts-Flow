import { NextResponse, type NextRequest } from "next/server";
import { testConnection } from "@/lib/ai";
import { aiErrorResponse, assertAiRateLimit, findConnection } from "@/lib/ai-server";
import { markAiConnectionTest } from "@/lib/store";

export const dynamic = "force-dynamic";

/** POST { "id": "<connection id>" } — checks credentials and reachability. */
export async function POST(request: NextRequest) {
  let body: { id?: string };
  try {
    body = (await request.json()) as { id?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const id = typeof body.id === "string" ? body.id : "";
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  try {
    assertAiRateLimit("ai-test");
    const connection = await findConnection(id);
    if (!connection) {
      return NextResponse.json({ error: "Connection not found" }, { status: 404 });
    }
    const result = await testConnection(connection);
    if (id !== "env") {
      await markAiConnectionTest(id, result.ok, result.ok ? undefined : result.message);
    }
    return NextResponse.json(result);
  } catch (error) {
    return aiErrorResponse(error);
  }
}
