import { CheckCircle2, Link2, ShieldAlert, XCircle } from "lucide-react";
import { AiSettings } from "@/components/AiSettings";
import { BackupCard } from "@/components/BackupCard";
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
        <CheckCircle2 className="h-4 w-4 text-ok-soft" />
      ) : (
        <XCircle className="h-4 w-4 text-subtle" />
      )}
      <span className={on ? "text-fg" : "text-muted"}>{label}</span>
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
        <Card className="mb-6 border-ok/30 bg-ok/10 p-4 text-sm text-ok-soft">
          YouTube account connected.
        </Card>
      ) : null}
      {error ? (
        <Card className="mb-6 border-danger/40 bg-danger/20 p-4 text-sm text-danger-soft">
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
                    <p className="text-sm font-medium text-fg">{status.channel.title}</p>
                    <p className="text-xs text-muted">{status.channel.handle ?? status.channel.id}</p>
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
                  <p className="text-sm text-muted">
                    To connect a channel, create OAuth credentials in the Google Cloud console, enable
                    the YouTube Data API v3 and YouTube Analytics API, then set{" "}
                    <code className="rounded bg-elevated px-1 py-0.5 text-xs">GOOGLE_CLIENT_ID</code>,{" "}
                    <code className="rounded bg-elevated px-1 py-0.5 text-xs">GOOGLE_CLIENT_SECRET</code>{" "}
                    and{" "}
                    <code className="rounded bg-elevated px-1 py-0.5 text-xs">GOOGLE_REDIRECT_URI</code>{" "}
                    in <code className="rounded bg-elevated px-1 py-0.5 text-xs">.env.local</code>.
                  </p>
                )}
              </div>
            </div>
          </Card>

          {status.env.enableAutoPublish ? null : (
            <Card className="mb-6 border-warn/30 bg-warn/10 p-4 text-sm text-warn-soft">
              Automatic publishing is switched off at the environment level: set{" "}
              <code className="rounded bg-warn/20 px-1">ENABLE_AUTO_PUBLISH=true</code> in{" "}
              <code className="rounded bg-warn/20 px-1">.env.local</code> and restart the server
              for the scheduler to run.
            </Card>
          )}

          <SettingsForm initial={settings} />

          <AiSettings />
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
            <p className="border-t border-line px-4 py-3 text-xs text-subtle">
              Data directory: <span className="font-mono">{status.env.dataDir}</span>
            </p>
          </Card>

          <BackupCard />

          <Card>
            <CardHeader title="Demo data" description="Sample plans to explore the interface" />
            <div className="p-4">
              <DemoDataButtons hasDemo={hasDemo} />
            </div>
          </Card>

          <Card className="border-warn/30 bg-warn/5">
            <div className="flex gap-3 p-4">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
              <div className="text-xs leading-relaxed text-warn-soft/90">
                <p className="font-semibold">Keep this app private</p>
                <p className="mt-1">
                  It stores your OAuth tokens on disk and can publish to your channel. Do not expose
                  it to the internet without authentication: set{" "}
                  <code className="rounded bg-warn/20 px-1">APP_PASSWORD</code> and put it behind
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
