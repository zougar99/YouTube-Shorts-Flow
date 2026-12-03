import { NextResponse, type NextRequest } from "next/server";
import { demoActivity, demoPlans } from "@/lib/demo";
import { appendActivity, clearActivity, listPlans, replacePlans } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Loads or removes the built-in demo plans (clearly labelled in the UI). */
export async function POST(request: NextRequest) {
  let action = "seed";
  try {
    const body = (await request.json()) as { action?: string };
    if (body?.action) action = body.action;
  } catch {
    // Default action.
  }

  if (action === "clear") {
    const plans = await listPlans();
    await replacePlans(plans.filter((plan) => !plan.demo));
    await clearActivity();
    return NextResponse.json({ ok: true, action });
  }

  if (action === "seed") {
    const plans = await listPlans();
    const fresh = demoPlans();
    await replacePlans([...plans.filter((plan) => !plan.demo), ...fresh]);
    await clearActivity();
    for (const entry of demoActivity().reverse()) {
      await appendActivity(entry);
    }
    return NextResponse.json({ ok: true, action, count: fresh.length });
  }

  return NextResponse.json({ error: `Unknown action "${action}"` }, { status: 400 });
}
