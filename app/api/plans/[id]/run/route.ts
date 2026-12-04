import { NextResponse, type NextRequest } from "next/server";
import { DEMO_PLAN_ERROR, isRunning, outputExists, runPlan } from "@/lib/pipeline";
import { getPlan, updatePlan } from "@/lib/store";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };
type Action = "prepare" | "publish" | "auto";
const ACTIONS: Action[] = ["prepare", "publish", "auto"];

/**
 * Starts a pipeline job in the background and returns immediately (202).
 * The UI polls GET /api/plans to follow progress.
 */
export async function POST(request: NextRequest, context: Context) {
  const { id } = await context.params;

  let action: Action = "auto";
  try {
    const body = (await request.json()) as { action?: string };
    if (body.action) {
      if (!ACTIONS.includes(body.action as Action)) {
        return NextResponse.json({ error: `Unknown action "${body.action}"` }, { status: 400 });
      }
      action = body.action as Action;
    }
  } catch {
    // Empty body: keep the default action.
  }

  const plan = await getPlan(id);
  if (!plan) return NextResponse.json({ error: "Plan not found" }, { status: 404 });
  if (plan.demo) {
    return NextResponse.json({ error: DEMO_PLAN_ERROR }, { status: 400 });
  }
  if (!plan.rightsConfirmed) {
    return NextResponse.json({ error: "Rights confirmation is required" }, { status: 400 });
  }
  if (plan.status === "published") {
    return NextResponse.json({ error: "This plan is already published" }, { status: 409 });
  }
  if (isRunning(id)) {
    return NextResponse.json({ ok: true, running: true }, { status: 202 });
  }
  if (action === "publish" && plan.status !== "ready") {
    return NextResponse.json(
      { error: "The clip must be rendered before it can be published" },
      { status: 409 },
    );
  }

  // Running a job manually is an explicit approval. When a rendered clip is
  // already on disk, "auto" / "publish" go straight to the upload.
  if (plan.status === "draft" || plan.status === "failed") {
    const rendered = action !== "prepare" && (await outputExists(plan));
    await updatePlan(id, (current) => {
      current.status = rendered ? "ready" : "approved";
      current.error = undefined;
    });
  }

  void runPlan(id, action);
  return NextResponse.json({ ok: true, action }, { status: 202 });
}
