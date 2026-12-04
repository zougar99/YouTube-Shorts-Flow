import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { appendActivity } from "@/lib/store";
import { exchangeCode, googleErrorMessage, resolveRedirectUri } from "@/lib/youtube";

export const dynamic = "force-dynamic";

const STATE_COOKIE = "sf_oauth_state";

function backToSettings(request: NextRequest, query: string): NextResponse {
  return NextResponse.redirect(new URL(`/settings?${query}`, request.url));
}

/** Google redirects here after the user granted (or denied) access. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const cookieStore = await cookies();
  const expectedState = cookieStore.get(STATE_COOKIE)?.value;
  cookieStore.delete(STATE_COOKIE);

  const denied = params.get("error");
  if (denied) {
    return backToSettings(request, `error=${encodeURIComponent(denied)}`);
  }

  const code = params.get("code");
  const state = params.get("state");
  if (!code || !state || !expectedState || state !== expectedState) {
    return backToSettings(request, "error=invalid_state");
  }

  try {
    await exchangeCode(code, resolveRedirectUri(request.url));
    await appendActivity({ level: "info", message: "YouTube account connected" });
    return backToSettings(request, "connected=1");
  } catch (error) {
    return backToSettings(request, `error=${encodeURIComponent(googleErrorMessage(error))}`);
  }
}
