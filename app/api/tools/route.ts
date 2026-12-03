import { NextResponse, type NextRequest } from "next/server";
import { getTools } from "@/lib/tools";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const refresh = request.nextUrl.searchParams.get("refresh") === "1";
  const tools = await getTools(refresh);
  return NextResponse.json({ tools });
}
