import { NextResponse, type NextRequest } from "next/server";
import { findHighlights } from "@/lib/highlights";
import { fetchRetention, fetchUploads } from "@/lib/youtube";

export const dynamic = "force-dynamic";

function number(value: string | null): number | undefined {
  if (value === null || value.trim() === "") return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/**
 * GET /api/youtube/highlights?videoId=…&length=45&count=3
 * Best moments of a video according to the audience retention curve.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const videoId = params.get("videoId") ?? "";
  if (!videoId) {
    return NextResponse.json({ error: "videoId is required" }, { status: 400 });
  }
  const lengthSec = number(params.get("length")) ?? 45;
  const count = number(params.get("count")) ?? 3;

  try {
    const retention = await fetchRetention(videoId);
    if (!retention.available) {
      return NextResponse.json(
        { error: retention.reason ?? "Audience retention is not available.", highlights: [] },
        { status: 200 },
      );
    }

    let durationSec = number(params.get("duration"));
    if (!durationSec) {
      const uploads = await fetchUploads(50).catch(() => []);
      durationSec = uploads.find((video) => video.id === videoId)?.durationSec;
    }
    if (!durationSec) {
      return NextResponse.json(
        { error: "The duration of this video is unknown.", highlights: [] },
        { status: 200 },
      );
    }

    const highlights = findHighlights(retention.points, durationSec, { lengthSec, count });
    return NextResponse.json({ highlights, durationSec, points: retention.points });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not load the retention curve" },
      { status: 500 },
    );
  }
}
