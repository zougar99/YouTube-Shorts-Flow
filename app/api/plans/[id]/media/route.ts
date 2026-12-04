import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { NextResponse, type NextRequest } from "next/server";
import { getPlan, planWorkDir } from "@/lib/store";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

function notFound() {
  return NextResponse.json({ error: "File not found" }, { status: 404 });
}

/** Streams the rendered clip (or its poster) with HTTP range support. */
export async function GET(request: NextRequest, context: Context) {
  const { id } = await context.params;
  const plan = await getPlan(id);
  if (!plan?.output) return notFound();

  const wantsPoster = request.nextUrl.searchParams.get("type") === "poster";
  const fileName = wantsPoster ? plan.output.poster : plan.output.file;
  if (!fileName) return notFound();

  const file = path.join(planWorkDir(id), path.basename(fileName));
  const stat = await fs.promises.stat(file).catch(() => null);
  if (!stat) return notFound();

  const contentType = wantsPoster ? "image/jpeg" : "video/mp4";
  const commonHeaders = {
    "Content-Type": contentType,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
  };

  const range = request.headers.get("range");
  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    if (!match) {
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${stat.size}` },
      });
    }
    const start = match[1] ? Number(match[1]) : 0;
    const end = match[2] ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1;
    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= stat.size) {
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${stat.size}` },
      });
    }
    const stream = Readable.toWeb(
      fs.createReadStream(file, { start, end }),
    ) as ReadableStream<Uint8Array>;
    return new Response(stream, {
      status: 206,
      headers: {
        ...commonHeaders,
        "Content-Range": `bytes ${start}-${end}/${stat.size}`,
        "Content-Length": String(end - start + 1),
      },
    });
  }

  const stream = Readable.toWeb(fs.createReadStream(file)) as ReadableStream<Uint8Array>;
  return new Response(stream, {
    status: 200,
    headers: { ...commonHeaders, "Content-Length": String(stat.size) },
  });
}
