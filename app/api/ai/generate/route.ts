import { NextResponse, type NextRequest } from "next/server";
import { aiErrorResponse, assertAiRateLimit } from "@/lib/ai-server";
import { generateMetadata, suggestClips } from "@/lib/ai-skills";
import { appendActivity, getActiveAiConnection } from "@/lib/store";

export const dynamic = "force-dynamic";

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function number(value: unknown): number | undefined {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/**
 * POST { "task": "metadata" | "clips", "input": { … } }
 *   metadata: title, description?, durationSec?, startSec, endSec, language?, transcript?
 *   clips:    title, description?, durationSec?, count?, language?, transcript?
 */
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const root = asRecord(body);
  const task = String(root.task ?? "");
  const input = asRecord(root.input);
  const title = String(input.title ?? "").trim().slice(0, 200);
  if (!title) return NextResponse.json({ error: "input.title is required" }, { status: 400 });

  try {
    assertAiRateLimit("ai-generate");
    const connection = await getActiveAiConnection();
    if (!connection) {
      return NextResponse.json(
        { error: "No AI provider is configured. Add one in Settings → AI." },
        { status: 400 },
      );
    }

    const context = {
      title,
      description: typeof input.description === "string" ? input.description : undefined,
      durationSec: number(input.durationSec),
      transcript: typeof input.transcript === "string" ? input.transcript : undefined,
      language: typeof input.language === "string" ? input.language : undefined,
    };

    if (task === "metadata") {
      const startSec = number(input.startSec) ?? 0;
      const endSec = number(input.endSec) ?? Math.min(60, context.durationSec ?? 60);
      const result = await generateMetadata(connection, {
        ...context,
        startSec,
        endSec: Math.max(startSec + 1, endSec),
      });
      await appendActivity({
        level: "info",
        message: `AI (${connection.name}): metadata generated for "${title.slice(0, 60)}"`,
      });
      return NextResponse.json({ result });
    }

    if (task === "clips") {
      const result = await suggestClips(connection, context, number(input.count) ?? 5);
      await appendActivity({
        level: "info",
        message: `AI (${connection.name}): ${result.length} clip ideas for "${title.slice(0, 60)}"`,
      });
      return NextResponse.json({ result });
    }

    return NextResponse.json({ error: 'task must be "metadata" or "clips"' }, { status: 400 });
  } catch (error) {
    return aiErrorResponse(error);
  }
}
