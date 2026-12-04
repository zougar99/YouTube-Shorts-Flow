import { NextResponse, type NextRequest } from "next/server";
import { mixIdeaWithAi } from "@/lib/ai-skills";
import { assertAiRateLimit } from "@/lib/ai-server";
import { BACKLOG, mixIdeaLocally } from "@/lib/ideas";
import { getActiveAiConnection, getIdea, updateIdea } from "@/lib/store";
import type { IdeaMix } from "@/lib/types";

export const dynamic = "force-dynamic";

/** The model is only shown the suggestions that are not in the app yet. */
const OPEN_BACKLOG = BACKLOG.filter((item) => !item.shipped);

type Context = { params: Promise<{ id: string }> };

/**
 * POST: mixes an idea with the built-in suggestions. The LLM is used when a
 * provider is connected; otherwise (or when it fails) the local matcher does
 * the job, so the feature always works.
 */
export async function POST(_request: NextRequest, context: Context) {
  const { id } = await context.params;
  const idea = await getIdea(id);
  if (!idea) return NextResponse.json({ error: "Idea not found" }, { status: 404 });

  let mode: "ai" | "local" = "local";
  let note: string | undefined;
  let mixes: IdeaMix[] = [];

  const connection = await getActiveAiConnection();
  if (connection) {
    try {
      assertAiRateLimit("idea-mix");
      const proposals = await mixIdeaWithAi(connection, idea, OPEN_BACKLOG);
      if (proposals.length > 0) {
        mixes = proposals.map((proposal, index) => ({
          id: `ai:${Date.now()}-${index}`,
          title: proposal.title,
          rationale: proposal.rationale,
          source: "ai" as const,
        }));
        mode = "ai";
      } else {
        note = "The model returned nothing usable: the built-in suggestions were used.";
      }
    } catch (error) {
      // Keep going with the local matcher; the reason is returned to the UI.
      const reason = error instanceof Error ? error.message : "error";
      note = `AI unavailable (${reason}). The built-in suggestions were used.`;
    }
  }

  if (mixes.length === 0) {
    mixes = mixIdeaLocally(idea);
  }

  const updated = await updateIdea(id, { mixes });
  return NextResponse.json({ idea: updated, mode, ...(note ? { note } : {}) });
}
