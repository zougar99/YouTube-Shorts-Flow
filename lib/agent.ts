import { randomUUID } from "node:crypto";
import path from "node:path";
import { env } from "./env";
import { runProcess } from "./tools";
import { appendAgentRun, appendActivity } from "./store";
import type { AgentId, AgentInfo, AgentMode, AgentRun } from "./types";

/**
 * Runs local coding agents (Claude Code, Codex, OpenCode or a custom command)
 * against this repository from the Dev Agent page. The feature is off unless
 * ENABLE_DEV_AGENT=true, and it never goes through a shell: the prompt is
 * always passed as a single argument.
 */

const TIMEOUT_MS = 10 * 60_000;
const MAX_OUTPUT = 40_000;

interface AgentSpec {
  id: AgentId;
  label: string;
  command: string;
  versionArgs: string[];
  /** Builds the argument list for a run. */
  args: (prompt: string, mode: AgentMode) => string[];
  install: string;
}

const AGENTS: AgentSpec[] = [
  {
    id: "claude",
    label: "Claude Code",
    command: "claude",
    versionArgs: ["--version"],
    // -p runs headless; plan mode never writes to the repository.
    args: (prompt, mode) => [
      "-p",
      prompt,
      "--permission-mode",
      mode === "plan" ? "plan" : "acceptEdits",
      "--output-format",
      "json",
    ],
    install: "npm i -g @anthropic-ai/claude-code",
  },
  {
    id: "codex",
    label: "Codex CLI",
    command: "codex",
    versionArgs: ["--version"],
    args: (prompt, mode) => [
      "exec",
      "--sandbox",
      mode === "plan" ? "read-only" : "workspace-write",
      "--skip-git-repo-check",
      prompt,
    ],
    install: "npm i -g @openai/codex",
  },
  {
    id: "opencode",
    label: "OpenCode",
    command: "opencode",
    versionArgs: ["--version"],
    args: (prompt, mode) => ["run", "--agent", mode === "plan" ? "plan" : "build", prompt],
    install: "npm i -g opencode-ai",
  },
  {
    id: "custom",
    label: "Custom command",
    command: env.devAgentCommand,
    versionArgs: [],
    args: (prompt) => [...env.devAgentArgs, prompt],
    install: "Set DEV_AGENT_COMMAND (and DEV_AGENT_ARGS) in .env.local",
  },
];

function specFor(id: AgentId): AgentSpec | undefined {
  return AGENTS.find((agent) => agent.id === id);
}

function truncate(value: string): string {
  return value.length > MAX_OUTPUT
    ? `${value.slice(0, MAX_OUTPUT)}\n… output truncated …`
    : value;
}

/** Which agents are installed on this machine. */
export async function detectAgents(): Promise<AgentInfo[]> {
  return Promise.all(
    AGENTS.map(async (agent): Promise<AgentInfo> => {
      if (agent.id === "custom" && !agent.command) {
        return { id: agent.id, label: agent.label, available: false, command: "" };
      }
      try {
        const result = await runProcess(agent.command, agent.versionArgs, { timeoutMs: 20_000 });
        if (result.code !== 0) {
          return { id: agent.id, label: agent.label, available: false, command: agent.command };
        }
        const version = (result.stdout || result.stderr).trim().split("\n")[0]?.trim();
        return {
          id: agent.id,
          label: agent.label,
          available: true,
          command: agent.command,
          version: version || undefined,
        };
      } catch {
        return { id: agent.id, label: agent.label, available: false, command: agent.command };
      }
    }),
  );
}

export function agentInstallHint(id: AgentId): string {
  return specFor(id)?.install ?? "";
}

export interface RunAgentInput {
  agent: AgentId;
  mode: AgentMode;
  prompt: string;
}

/** Runs one agent in the repository root and records the result. */
export async function runAgent(input: RunAgentInput): Promise<AgentRun> {
  if (!env.enableDevAgent) {
    throw new Error("The dev agent is disabled. Set ENABLE_DEV_AGENT=true in .env.local.");
  }
  const spec = specFor(input.agent);
  if (!spec || !spec.command) throw new Error("Unknown agent");

  const prompt = input.prompt.trim();
  if (!prompt) throw new Error("The prompt is empty");
  if (prompt.length > 8000) throw new Error("The prompt is too long (8000 characters maximum)");

  const args = spec.args(prompt, input.mode);
  const startedAt = new Date().toISOString();
  const begin = Date.now();
  let run: AgentRun;
  try {
    const result = await runProcess(spec.command, args, {
      cwd: path.resolve(process.cwd()),
      timeoutMs: TIMEOUT_MS,
    });
    const output = (result.stdout || result.stderr).trim();
    run = {
      id: randomUUID(),
      agent: input.agent,
      mode: input.mode,
      prompt,
      output: truncate(output || "(no output)"),
      ok: result.code === 0,
      code: result.code,
      startedAt,
      durationMs: Date.now() - begin,
    };
  } catch (error) {
    run = {
      id: randomUUID(),
      agent: input.agent,
      mode: input.mode,
      prompt,
      output: truncate(error instanceof Error ? error.message : String(error)),
      ok: false,
      code: -1,
      startedAt,
      durationMs: Date.now() - begin,
    };
  }

  await appendAgentRun(run);
  await appendActivity({
    level: run.ok ? "info" : "warn",
    message: `Dev agent (${spec.label}, ${input.mode}) ${run.ok ? "finished" : "failed"} in ${Math.round(run.durationMs / 1000)}s`,
  });
  return run;
}
