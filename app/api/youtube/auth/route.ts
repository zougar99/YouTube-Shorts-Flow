import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { buildAuthUrl, hasOAuthConfig, resolveRedirectUri } from "@/lib/youtube";

export const dynamic = "force-dynamic";

const STATE_COOKIE = "sf_oauth_state";

/** Starts the Google OAuth consent screen. */
export async function GET(request: NextRequest) {
  if (!hasOAuthConfig()) {
    return NextResponse.redirect(new URL("/settings?error=oauth_not_configured", request.url));
  }

  const state = randomUUID();
  const redirectUri = resolveRedirectUri(request.url);
  const consentUrl = buildAuthUrl(redirectUri, state);

  const cookieStore = await cookies();
  cookieStore.set(STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:",
    path: "/",
    maxAge: 600,
  });

  return NextResponse.redirect(consentUrl);
}
