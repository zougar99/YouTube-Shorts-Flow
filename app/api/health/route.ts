import { NextResponse } from "next/server";
import { APP_NAME, APP_VERSION } from "@/lib/version";
import { getAuthMode } from "@/lib/youtube";

export const dynamic = "force-dynamic";

/**
 * GET: liveness probe for uptime monitors and container health checks.
 * It is public (also when APP_PASSWORD is set) and never returns a secret.
 */
export async function GET() {
  let mode = "demo";
  try {
    mode = await getAuthMode();
  } catch {
    // An unreadable token file must not make the probe fail.
  }
  return NextResponse.json(
    {
      ok: true,
      app: APP_NAME,
      version: APP_VERSION,
      mode,
      uptimeSec: Math.round(process.uptime()),
      time: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
