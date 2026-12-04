import { NextResponse, type NextRequest } from "next/server";
import { appendActivity, createPlan, listPlans } from "@/lib/store";
import { validatePlanInput } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function GET() {
  const plans = await listPlans();
  return NextResponse.json({ plans });
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const result = validatePlanInput(body);
  if (!result.ok) {
    return NextResponse.json({ error: result.errors.join(" "), errors: result.errors }, { status: 400 });
  }

  const plan = await createPlan(result.value);
  await appendActivity({
    level: "info",
    message: `Plan created: ${plan.clip.title}`,
    planId: plan.id,
  });
  return NextResponse.json({ plan }, { status: 201 });
}
