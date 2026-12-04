import { NextResponse, type NextRequest } from "next/server";
import { aiErrorResponse, assertAiRateLimit } from "@/lib/ai-server";
import { analystReply, buildAnalystContext } from "@/lib/ai-skills";
import { getActiveAiConnection } from "@/lib/store";
import type { AiChatMessage } from "@/lib/types";

export const dynamic = "force-dynamic";

/** POST { "messages": [{ "role": "user" | "assistant", "content": "…" }] } */
export async function POST(request: NextRequest) {
  let body: { messages?: unknown };
  try {
    body = (await request.json()) as { messages?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const raw = Array.isArray(body.messages) ? body.messages : [];
  const messages: AiChatMessage[] = raw
    .map((item) => {
      const record = (typeof item === "object" && item !== null ? item : {}) as Record<
        string,
        unknown
      >;
      const role = record.role === "assistant" ? "assistant" : "user";
      const content = typeof record.content === "string" ? record.content.trim() : "";
      return { role: role as "user" | "assistant", content };
    })
    .filter((message) => message.content.length > 0)
    .map((message) => ({ ...message, content: message.content.slice(0, 4000) }));

  const last = messages[messages.length - 1];
  if (!last || last.role !== "user") {
    return NextResponse.json({ error: "The last message must come from the user" }, { status: 400 });
  }

  try {
    assertAiRateLimit("ai-chat");
    const connection = await getActiveAiConnection();
    if (!connection) {
      return NextResponse.json(
        { error: "No AI provider is configured. Add one in Settings → AI." },
        { status: 400 },
      );
    }
    const context = await buildAnalystContext();
    const reply = await analystReply(connection, context, messages.slice(0, -1), last.content);
    return NextResponse.json({ reply });
  } catch (error) {
    return aiErrorResponse(error);
  }
}
