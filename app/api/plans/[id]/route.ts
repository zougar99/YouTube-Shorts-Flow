import { NextResponse, type NextRequest } from "next/server";
import { isRunning } from "@/lib/pipeline";
import { appendActivity, appendPlanLog, deletePlan, getPlan, updatePlan } from "@/lib/store";
import { ACTIVE_STATUSES, type PlanClip, type PlanSource } from "@/lib/types";
import { validatePlanInput } from "@/lib/validate";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

function badRequest(message: string, errors?: string[]) {
  return NextResponse.json({ error: message, ...(errors ? { errors } : {}) }, { status: 400 });
}

function notFound() {
  return NextResponse.json({ error: "Plan not found" }, { status: 404 });
}

export async function GET(_request: NextRequest, context: Context) {
  const { id } = await context.params;
  const plan = await getPlan(id);
  return plan ? NextResponse.json({ plan }) : notFound();
}

export async function PATCH(request: NextRequest, context: Context) {
  const { id } = await context.params;
  const plan = await getPlan(id);
  if (!plan) return notFound();

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return badRequest("Invalid JSON body");
  }

  const busy = isRunning(id) || ACTIVE_STATUSES.includes(plan.status);
  const action = typeof body.action === "string" ? body.action : null;

  if (action) {
    if (busy) {
      return NextResponse.json({ error: "A job is currently running for this plan" }, { status: 409 });
    }
    switch (action) {
      case "approve":
      case "retry": {
        if (!plan.rightsConfirmed) return badRequest("Rights confirmation is required");
        if (!["draft", "failed"].includes(plan.status)) {
          return badRequest(`Cannot ${action} a plan with status "${plan.status}"`);
        }
        const updated = await updatePlan(id, (current) => {
          current.status = "approved";
          current.error = undefined;
        });
        await appendPlanLog(id, "info", action === "retry" ? "Retrying" : "Approved for processing");
        return NextResponse.json({ plan: updated });
      }
      case "unschedule": {
        const updated = await updatePlan(id, (current) => {
          current.scheduledAt = null;
        });
        await appendPlanLog(id, "info", "Schedule removed");
        return NextResponse.json({ plan: updated });
      }
      case "reset": {
        if (plan.status === "published") return badRequest("A published plan cannot be reset");
        const updated = await updatePlan(id, (current) => {
          current.status = "draft";
          current.error = undefined;
          current.progress = undefined;
          current.scheduledAt = null;
          current.output = undefined;
        });
        await appendPlanLog(id, "info", "Plan reset to draft");
        return NextResponse.json({ plan: updated });
      }
      default:
        return badRequest(`Unknown action "${action}"`);
    }
  }

  // ----- field updates (edit form, inline schedule) -----
  if (busy) {
    return NextResponse.json({ error: "A job is currently running for this plan" }, { status: 409 });
  }
  if (plan.status === "published") return badRequest("A published plan cannot be edited");

  const rawClip =
    typeof body.clip === "object" && body.clip !== null ? (body.clip as Partial<PlanClip>) : {};
  const merged = {
    source: (body.source as PlanSource | undefined) ?? plan.source,
    clip: { ...plan.clip, ...rawClip },
    rightsConfirmed:
      typeof body.rightsConfirmed === "boolean" ? body.rightsConfirmed : plan.rightsConfirmed,
    scheduledAt: body.scheduledAt === undefined ? plan.scheduledAt : body.scheduledAt,
  };

  const result = validatePlanInput(merged);
  if (!result.ok) return badRequest(result.errors.join(" "), result.errors);

  const next = result.value;
  const renderChanged =
    next.clip.startSec !== plan.clip.startSec ||
    next.clip.endSec !== plan.clip.endSec ||
    next.clip.fit !== plan.clip.fit ||
    next.clip.caption !== plan.clip.caption ||
    (next.clip.subtitles === true) !== (plan.clip.subtitles === true) ||
    (next.clip.script ?? "") !== (plan.clip.script ?? "") ||
    next.source.type !== plan.source.type ||
    next.source.videoId !== plan.source.videoId ||
    next.source.path !== plan.source.path;

  const updated = await updatePlan(id, (current) => {
    current.source = next.source;
    current.clip = next.clip;
    current.rightsConfirmed = next.rightsConfirmed;
    current.scheduledAt = next.scheduledAt;
    if (renderChanged && current.output) {
      // The rendered file no longer matches the plan: it has to be rendered again.
      current.output = undefined;
      if (current.status === "ready") current.status = "approved";
    }
  });
  await appendPlanLog(id, "info", "Plan updated");
  return NextResponse.json({ plan: updated });
}

export async function DELETE(_request: NextRequest, context: Context) {
  const { id } = await context.params;
  if (isRunning(id)) {
    return NextResponse.json({ error: "A job is currently running for this plan" }, { status: 409 });
  }
  const deleted = await deletePlan(id);
  if (!deleted) return notFound();
  await appendActivity({ level: "warn", message: "Plan deleted", planId: id });
  return NextResponse.json({ ok: true });
}
