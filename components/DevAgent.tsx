"use client";

import {
  Bot,
  Check,
  Copy,
  Loader2,
  Play,
  ShieldCheck,
  Terminal,
  Wrench,
} from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import type { AgentId, AgentInfo, AgentMode, AgentRun } from "@/lib/types";
import { Alert, Badge, buttonStyles, Card, CardHeader, inputStyles } from "./ui";

interface DevAgentProps {
  enabled: boolean;
  agents: AgentInfo[];
  runs: AgentRun[];
  /** Prompt pre-filled from the Ideas page. */
  initialPrompt?: string;
  mcp: {
    tokenRequired: boolean;
    tokenHint: string;
    tools: { name: string; description: string }[];
  };
}

const INSTALL_HINTS: Record<AgentId, string> = {
  claude: "npm i -g @anthropic-ai/claude-code",
  codex: "npm i -g @openai/codex",
  opencode: "npm i -g opencode-ai",
  custom: "Set DEV_AGENT_COMMAND (and DEV_AGENT_ARGS) in .env.local",
};

const TOKEN_ENV = "SHORTS_FLOW_MCP_TOKEN";

/** window.location.origin without a hydration mismatch. */
function useOrigin(): string {
  return useSyncExternalStore(
    () => () => undefined,
    () => window.location.origin,
    () => "http://localhost:3000",
  );
}

function CodeBlock({ label, code }: { label: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard is unavailable: the text can still be selected by hand.
    }
  };
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-bg">
      <div className="flex items-center justify-between border-b border-line px-3 py-1.5">
        <span className="text-xs font-medium text-muted">{label}</span>
        <button type="button" onClick={() => void copy()} className={buttonStyles.small}>
          {copied ? <Check className="h-3.5 w-3.5 text-ok" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed text-fg-soft">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function DevAgent({
  enabled,
  agents: initialAgents,
  runs: initialRuns,
  initialPrompt = "",
  mcp,
}: DevAgentProps) {
  const origin = useOrigin();
  const endpoint = `${origin}/api/mcp`;

  const [agents, setAgents] = useState<AgentInfo[]>(initialAgents);
  const [runs, setRuns] = useState<AgentRun[]>(initialRuns);
  const [agent, setAgent] = useState<AgentId>(
    initialAgents.find((item) => item.available)?.id ?? "claude",
  );
  const [mode, setMode] = useState<AgentMode>("plan");
  const [prompt, setPrompt] = useState(initialPrompt);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    try {
      const response = await fetch("/api/agent");
      if (!response.ok) return;
      const data = (await response.json()) as { agents: AgentInfo[]; runs: AgentRun[] };
      setAgents(data.agents);
      setRuns(data.runs);
    } catch {
      // Keep the current list.
    }
  };

  const run = async () => {
    if (!prompt.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agent, mode, prompt }),
      });
      const data = (await response.json().catch(() => ({}))) as { run?: AgentRun; error?: string };
      if (!response.ok || !data.run) throw new Error(data.error ?? "The agent could not be started");
      setRuns([data.run, ...runs]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The agent could not be started");
    } finally {
      setBusy(false);
    }
  };

  const selected = agents.find((item) => item.id === agent);
  const latest = runs[0];

  const claudeConfig = JSON.stringify(
    {
      mcpServers: {
        "shorts-flow": {
          type: "http",
          url: endpoint,
          ...(mcp.tokenRequired
            ? { headers: { Authorization: `Bearer \${${TOKEN_ENV}}` } }
            : {}),
        },
      },
    },
    null,
    2,
  );
  const codexConfig = [
    "[mcp_servers.shorts-flow]",
    `url = "${endpoint}"`,
    ...(mcp.tokenRequired ? [`bearer_token_env_var = "${TOKEN_ENV}"`] : []),
  ].join("\n");
  const opencodeConfig = JSON.stringify(
    {
      $schema: "https://opencode.ai/config.json",
      mcp: {
        "shorts-flow": {
          type: "remote",
          url: endpoint,
          enabled: true,
          ...(mcp.tokenRequired
            ? { headers: { Authorization: `Bearer {env:${TOKEN_ENV}}` } }
            : {}),
        },
      },
    },
    null,
    2,
  );
  const claudeCli = `claude mcp add --transport http shorts-flow ${endpoint}${
    mcp.tokenRequired ? ` --header "Authorization: Bearer $${TOKEN_ENV}"` : ""
  }`;
  const codexCli = `codex mcp add shorts-flow --url ${endpoint}${
    mcp.tokenRequired ? ` --bearer-token-env-var ${TOKEN_ENV}` : ""
  }`;
  const opencodeCli = `opencode mcp add shorts-flow --url ${endpoint}${
    mcp.tokenRequired ? ` --header 'Authorization=Bearer $${TOKEN_ENV}'` : ""
  }`;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="Coding agents"
          description="Run Claude Code, Codex or OpenCode on this repository from the browser. Plan mode never writes to the project."
          action={
            <button type="button" onClick={() => void refresh()} className={buttonStyles.small}>
              <Wrench className="h-3.5 w-3.5" />
              Re-check
            </button>
          }
        />
        <div className="space-y-4 p-4">
          {!enabled ? (
            <Alert
              tone="warn"
              icon={<ShieldCheck className="h-4 w-4" />}
              title="The dev agent is switched off"
              description="Set ENABLE_DEV_AGENT=true in .env.local and restart the server. It can edit this repository, so keep it for local use."
            />
          ) : null}

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {agents.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setAgent(item.id)}
                className={`rounded-lg border p-3 text-left transition ${
                  agent === item.id
                    ? "border-brand bg-brand/10"
                    : "border-line bg-bg hover:bg-elevated"
                }`}
              >
                <div className="flex items-center gap-2">
                  <Bot className="h-4 w-4 text-brand-soft" />
                  <span className="text-sm font-medium text-fg">{item.label}</span>
                </div>
                <p className="mt-1 truncate text-xs text-muted">
                  {item.available ? item.version ?? "installed" : "not installed"}
                </p>
              </button>
            ))}
          </div>

          {selected && !selected.available ? (
            <p className="text-xs text-muted">
              Install it with{" "}
              <code className="rounded bg-elevated px-1 py-0.5 font-mono">
                {INSTALL_HINTS[selected.id]}
              </code>{" "}
              and make sure it is on the PATH of the server process.
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted">Mode</span>
            {(["plan", "edit"] as AgentMode[]).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setMode(item)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  mode === item
                    ? "border-brand bg-brand/10 text-brand-soft"
                    : "border-line text-muted hover:text-fg"
                }`}
              >
                {item === "plan" ? "Plan (read-only)" : "Edit (can change files)"}
              </button>
            ))}
          </div>

          <textarea
            rows={4}
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder="Add a page that lists my best performing Shorts by retention…"
            disabled={!enabled || busy}
            className={inputStyles}
          />

          {error ? (
            <p className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger-soft">
              {error}
            </p>
          ) : null}

          <button
            type="button"
            onClick={() => void run()}
            disabled={!enabled || busy || !prompt.trim() || !selected?.available}
            className={buttonStyles.primary}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            {busy ? "Running…" : "Run agent"}
          </button>

          {latest ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={latest.ok ? "ok" : "danger"}>{latest.ok ? "finished" : "failed"}</Badge>
                <Badge tone="neutral">
                  {latest.agent} · {latest.mode}
                </Badge>
                <span className="text-xs text-subtle">
                  {Math.round(latest.durationMs / 1000)}s · exit code {latest.code}
                </span>
              </div>
              <pre className="max-h-96 overflow-auto rounded-lg border border-line bg-bg p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap text-fg-soft">
                {latest.output}
              </pre>
            </div>
          ) : null}

          {runs.length > 1 ? (
            <details className="text-sm">
              <summary className="cursor-pointer text-xs font-medium text-muted">
                Previous runs ({runs.length - 1})
              </summary>
              <ul className="mt-2 space-y-2">
                {runs.slice(1).map((item) => (
                  <li key={item.id} className="rounded-lg border border-line p-2">
                    <p className="truncate text-xs text-fg-soft">{item.prompt}</p>
                    <p className="mt-1 text-[11px] text-subtle">
                      {item.agent} · {item.mode} · {item.ok ? "finished" : "failed"} ·{" "}
                      {Math.round(item.durationMs / 1000)}s
                    </p>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </div>
      </Card>

      <Card>
        <CardHeader
          title="MCP server"
          description="Let Claude Code, Codex, OpenCode or any MCP client read the channel, the analytics and the pipeline of this app."
        />
        <div className="space-y-4 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Terminal className="h-4 w-4 text-muted" />
            <code className="rounded bg-elevated px-2 py-1 font-mono text-xs text-fg">
              {endpoint}
            </code>
            <Badge tone={mcp.tokenRequired ? "ok" : "warn"}>
              {mcp.tokenRequired ? `token required (${mcp.tokenHint})` : "no token"}
            </Badge>
          </div>
          {!mcp.tokenRequired ? (
            <p className="text-xs text-muted">
              The endpoint is open to local clients. To require a token, set{" "}
              <code className="rounded bg-elevated px-1 font-mono">MCP_TOKEN</code> in{" "}
              <code className="rounded bg-elevated px-1 font-mono">.env.local</code>, restart the
              server, then export it as{" "}
              <code className="rounded bg-elevated px-1 font-mono">{TOKEN_ENV}</code> in the shell
              that runs your agent.
            </p>
          ) : null}

          <div>
            <p className="mb-2 text-xs font-medium text-muted">Tools exposed (read-only)</p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {mcp.tools.map((tool) => (
                <li key={tool.name} className="rounded-lg border border-line p-2">
                  <p className="font-mono text-xs text-fg">{tool.name}</p>
                  <p className="mt-0.5 text-xs text-muted">{tool.description}</p>
                </li>
              ))}
            </ul>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="space-y-2">
              <p className="text-sm font-medium text-fg">Claude Code</p>
              <CodeBlock label=".mcp.json (project root)" code={claudeConfig} />
              <CodeBlock label="CLI" code={claudeCli} />
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium text-fg">Codex</p>
              <CodeBlock label="~/.codex/config.toml" code={codexConfig} />
              <CodeBlock label="CLI" code={codexCli} />
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium text-fg">OpenCode</p>
              <CodeBlock label="opencode.json" code={opencodeConfig} />
              <CodeBlock label="CLI" code={opencodeCli} />
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
