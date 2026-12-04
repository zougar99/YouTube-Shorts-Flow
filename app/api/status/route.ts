import { NextResponse } from "next/server";
import { loadStatus } from "@/lib/data";
import { getTools } from "@/lib/tools";

export const dynamic = "force-dynamic";

export async function GET() {
  const status = await loadStatus();
  // Tool detection spawns processes: warm the cache in the background instead
  // of delaying the first response.
  if (!status.tools) {
    void getTools().catch(() => undefined);
  }
  return NextResponse.json(status);
}
