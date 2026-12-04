import { NextResponse } from "next/server";
import { invalidateCache } from "@/lib/cache";
import { appendActivity, clearTokens } from "@/lib/store";
import { disconnect } from "@/lib/youtube";

export const dynamic = "force-dynamic";

export async function POST() {
  await disconnect();
  await clearTokens();
  invalidateCache("yt:");
  await appendActivity({ level: "warn", message: "YouTube account disconnected" });
  return NextResponse.json({ ok: true });
}
