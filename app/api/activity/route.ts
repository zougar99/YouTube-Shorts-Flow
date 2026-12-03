import { NextResponse } from "next/server";
import { listActivity } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ activity: await listActivity(50) });
}
