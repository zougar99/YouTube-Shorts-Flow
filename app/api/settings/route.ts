import { NextResponse, type NextRequest } from "next/server";
import { invalidateCache } from "@/lib/cache";
import { settingsPatch } from "@/lib/settings";
import { getSettings, updateSettings } from "@/lib/store";
import type { Settings } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ settings: await getSettings() });
}

export async function PUT(request: NextRequest) {
  let body: Partial<Settings>;
  try {
    body = (await request.json()) as Partial<Settings>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const current = await getSettings();
  const { patch, errors } = settingsPatch(current, body);

  if (errors.length > 0) {
    return NextResponse.json({ error: errors.join(" "), errors }, { status: 400 });
  }

  const settings = await updateSettings(patch);
  invalidateCache("yt:");
  return NextResponse.json({ settings });
}
