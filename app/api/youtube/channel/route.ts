import { NextResponse, type NextRequest } from "next/server";
import { loadChannelData } from "@/lib/data";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const limit = Number(request.nextUrl.searchParams.get("limit") ?? "50");
  const data = await loadChannelData(Number.isFinite(limit) ? Math.min(200, Math.max(1, limit)) : 50);
  return NextResponse.json(data);
}
