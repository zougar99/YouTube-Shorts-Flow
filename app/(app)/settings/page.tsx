import { CheckCircle2, Link2, ShieldAlert, XCircle } from "lucide-react";
import { DemoDataButtons, DisconnectButton } from "@/components/ConnectionActions";
import { SettingsForm } from "@/components/SettingsForm";
import { ToolsCard } from "@/components/ToolsCard";
import { buttonStyles, Card, CardHeader, PageHeader } from "@/components/ui";
import { loadStatus } from "@/lib/data";
import { getSettings, listPlans } from "@/lib/store";

export const dynamic = "force-dynamic";

export const metadata = { title: "Settings" };

function Flag({ on, label }: { on: boolean; label: string }) {
  return (
    <li className="flex items-center gap-2 text-sm">
      {on ? (
        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
      ) : (
        <XCircle className="h-4 w-4 text-zinc-500" />
      )}
      <span className={on ? "text-zinc-100" : "text-zinc-400"}>{label}</span>
    </li>
  );
}

export default async function SettingsPage(props: {
  searchParams: Promise<{ connected?: string; error?: string }>;
}) {
  const { connected, error } = await props.searchParams;
  const [status, settings, plans] = await Promise.all([
    loadStatus(),
    getSettings(),
    listPlans(),
  ]);
  const hasDemo = plans.some((plan) => plan.demo);

  return (
    <>
      <PageHeader
        title="Settings"
        description="Connect your channel, tune the scheduler and check the pipeline tools."
      />

      {connected ? (
        <Card className="mb-6 border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-200">
          YouTube account connected.
        </Card>
      ) : null}
      {error ? (
        <Card className="mb-6 border-red-900/60 bg-red-950/30 p-4 text-sm text-red-200">
          {error === "oauth_not_configured"
            ? "Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.local, then restart the server."
            : `Connection error: ${error}`}
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card>
            <CardHeader
              title="YouTube connection"
              description={
                status.mode === "oauth"
                  ? "Connected: reading, analytics and uploads are available."
                  : status.mode === "apikey"
                    ? "Read-only mode: browsing works with an API key, uploading does not."
                    : "Not connected: the app shows demo data."
              }
            />
            <div className="space-y-4 p-4">
              {status.channel ? (
                <div className="flex items-center gap-3">
                  {status.channel.thumbnail ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={status.channel.thumbnail}
                      alt=""
                      className="h-10 w-10 rounded-full object-cover"
                    />
                  ) : null}
                  <div>
                    <p className="text-sm font-medium text-zinc-100">{status.channel.title}</p>
                    <p className="text-xs text-zinc-400">{status.channel.handle ?? status.channel.id}</p>
                  </div>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-2">
                {status.mode === "oauth" ? (
                  <DisconnectButton />
                ) : status.env.hasOAuthConfig ? (
                  <a href="/api/youtube/auth" className={buttonStyles.primary}>
                    <Link2 className="h-4 w-4" />
                    Connect YouTube
                  </a>
                ) : (
                  <p className="text-sm text-zinc-400">
                    To connect a channel, create OAuth credentials in the Google Cloud console, enable
                    the YouTube Data API v3 and YouTube Analytics API, then set{" "}
                    <code className="rounded bg-zinc-800 px-1 py-0.5 text-xs">GOOGLE_CLIENT_ID</code>,{" "}
                    <code className="rounded bg-zinc-800 px-1 py-0.5 text-xs">GOOGLE_CLIENT_SECRET</code>{" "}
                    and{" "}
                    <code className="rounded bg-zinc-800 px-1 py-0.5 text-xs">GOOGLE_REDIRECT_URI</code>{" "}
                    in <code className="rounded bg-zinc-800 px-1 py-0.5 text-xs">.env.local</code>.
                  </p>
                )}
              </div>
            </div>
          </Card>

          {status.env.enableAutoPublish ? null : (
            <Card className="mb-6 border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
              Automatic publishing is switched off at the environment level: set{" "}
              <code className="rounded bg-amber-500/20 px-1">ENABLE_AUTO_PUBLISH=true</code> in{" "}
              <code className="rounded bg-amber-500/20 px-1">.env.local</code> and restart the server
              for the scheduler to run.
            </Card>
          )}

          <SettingsForm initial={settings} />
        </div>

        <div className="space-y-6">
          <ToolsCard />

          <Card>
            <CardHeader title="Environment" description="Read from .env.local at server start" />
            <ul className="space-y-2 p-4">
              <Flag on={status.env.enableClipDownload} label="ENABLE_CLIP_DOWNLOAD" />
              <Flag on={status.env.enableAutoPublish} label="ENABLE_AUTO_PUBLISH" />
              <Flag on={status.env.hasOAuthConfig} label="Google OAuth credentials" />
              <Flag on={status.env.hasApiKey} label="YOUTUBE_API_KEY" />
              <Flag on={status.env.passwordProtected} label="Password protection (APP_PASSWORD)" />
            </ul>
            <p className="border-t border-zinc-800 px-4 py-3 text-xs text-zinc-500">
              Data directory: <span className="font-mono">{status.env.dataDir}</span>
            </p>
          </Card>

          <Card>
            <CardHeader title="Demo data" description="Sample plans to explore the interface" />
            <div className="p-4">
              <DemoDataButtons hasDemo={hasDemo} />
            </div>
          </Card>

          <Card className="border-amber-500/30 bg-amber-500/5">
            <div className="flex gap-3 p-4">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div className="text-xs leading-relaxed text-amber-200/90">
                <p className="font-semibold">Keep this app private</p>
                <p className="mt-1">
                  It stores your OAuth tokens on disk and can publish to your channel. Do not expose
                  it to the internet without authentication: set{" "}
                  <code className="rounded bg-amber-500/20 px-1">APP_PASSWORD</code> and put it behind
                  HTTPS (a reverse proxy).
                </p>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
