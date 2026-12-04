import { NextResponse, type NextRequest } from "next/server";
import { BACKLOG, backlogItem } from "@/lib/ideas";
import { createIdea, listIdeas } from "@/lib/store";
import type { IdeaCategory, IdeaImpact } from "@/lib/types";

export const dynamic = "force-dynamic";

const CATEGORIES: IdeaCategory[] = ["content", "workflow", "analytics", "ai", "dev", "other"];
const IMPACTS: IdeaImpact[] = ["low", "medium", "high"];

/** GET: the user's ideas and the built-in suggestions. */
export async function GET() {
  const ideas = await listIdeas();
  return NextResponse.json({ ideas, backlog: BACKLOG });
}

/** POST: a new idea, either written by the user or copied from the backlog. */
export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  // "Add to my ideas" on a backlog suggestion.
  if (typeof body.backlogId === "string" && body.backlogId) {
    const item = backlogItem(body.backlogId);
    if (!item) return NextResponse.json({ error: "Unknown suggestion" }, { status: 400 });
    const idea = await createIdea({
      title: item.title,
      notes: item.description,
      category: item.category,
      impact: item.impact,
      source: "backlog",
      backlogId: item.id,
    });
    return NextResponse.json({ idea }, { status: 201 });
  }

  const title = typeof body.title === "string" ? body.title.trim().slice(0, 140) : "";
  if (!title) return NextResponse.json({ error: "A title is required" }, { status: 400 });
  const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 3000) : "";
  const category = CATEGORIES.includes(body.category as IdeaCategory)
    ? (body.category as IdeaCategory)
    : "other";
  const impact = IMPACTS.includes(body.impact as IdeaImpact)
    ? (body.impact as IdeaImpact)
    : "medium";

  const idea = await createIdea({ title, notes, category, impact });
  return NextResponse.json({ idea }, { status: 201 });
}
