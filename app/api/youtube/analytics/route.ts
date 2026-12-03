import { NextResponse } from "next/server";
import { loadAnalyticsData } from "@/lib/data";

export const dynamic = "force-dynamic";

export async function GET() {
  const data = await loadAnalyticsData();
  return NextResponse.json(data);
}
