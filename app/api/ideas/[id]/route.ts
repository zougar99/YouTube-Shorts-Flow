import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { deleteIdea, getIdea, updateIdea } from "@/lib/store";
import type { Idea, IdeaCategory, IdeaImpact, IdeaStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

const CATEGORIES: IdeaCategory[] = ["content", "workflow", "analytics", "ai", "dev", "other"];
const IMPACTS: IdeaImpact[] = ["low", "medium", "high"];
const STATUSES: IdeaStatus[] = ["inbox", "planned", "doing", "done", "dropped"];

function notFound() {
  return NextResponse.json({ error: "Idea not found" }, { status: 404 });
}

/** PATCH: status, text fields, or add / remove a suggestion. */
export async function PATCH(request: NextRequest, context: Context) {
  const { id } = await context.params;
  const idea = await getIdea(id);
  if (!idea) return notFound();

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const patch: Partial<Omit<Idea, "id" | "createdAt">> = {};
  if (typeof body.title === "string" && body.title.trim()) {
    patch.title = body.title.trim().slice(0, 140);
  }
  if (typeof body.notes === "string") patch.notes = body.notes.trim().slice(0, 3000);
  if (CATEGORIES.includes(body.category as IdeaCategory)) {
    patch.category = body.category as IdeaCategory;
  }
  if (IMPACTS.includes(body.impact as IdeaImpact)) patch.impact = body.impact as IdeaImpact;
  if (STATUSES.includes(body.status as IdeaStatus)) patch.status = body.status as IdeaStatus;

  if (typeof body.removeMixId === "string") {
    patch.mixes = idea.mixes.filter((mix) => mix.id !== body.removeMixId);
  }
  if (typeof body.addMix === "object" && body.addMix !== null) {
    const mix = body.addMix as Record<string, unknown>;
    const title = typeof mix.title === "string" ? mix.title.trim().slice(0, 140) : "";
    if (!title) return NextResponse.json({ error: "The suggestion needs a title" }, { status: 400 });
    patch.mixes = [
      ...idea.mixes,
      {
        id: randomUUID(),
        title,
        rationale: typeof mix.rationale === "string" ? mix.rationale.trim().slice(0, 400) : "",
        source: mix.source === "ai" ? "ai" : "backlog",
      },
    ];
  }

  const updated = await updateIdea(id, patch);
  return updated ? NextResponse.json({ idea: updated }) : notFound();
}

export async function DELETE(_request: NextRequest, context: Context) {
  const { id } = await context.params;
  const deleted = await deleteIdea(id);
  return deleted ? NextResponse.json({ ok: true }) : notFound();
}
