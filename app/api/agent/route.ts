import { NextResponse, type NextRequest } from "next/server";
import { detectAgents, runAgent } from "@/lib/agent";
import { env } from "@/lib/env";
import { listAgentRuns } from "@/lib/store";
import type { AgentId, AgentMode } from "@/lib/types";

export const dynamic = "force-dynamic";

const AGENT_IDS: AgentId[] = ["claude", "codex", "opencode", "custom"];
const MODES: AgentMode[] = ["plan", "edit"];

/** GET: installed agents, the feature flag and the run history. */
export async function GET() {
  const runs = await listAgentRuns(10);
  if (!env.enableDevAgent) {
    return NextResponse.json({ enabled: false, agents: [], runs });
  }
  const agents = await detectAgents();
  return NextResponse.json({ enabled: true, agents, runs });
}

/** POST { agent, mode, prompt }: runs an agent in the repository and returns its output. */
export async function POST(request: NextRequest) {
  if (!env.enableDevAgent) {
    return NextResponse.json(
      { error: "The dev agent is disabled. Set ENABLE_DEV_AGENT=true in .env.local." },
      { status: 403 },
    );
  }
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const agent = body.agent as AgentId;
  const mode = body.mode === "edit" ? "edit" : "plan";
  const prompt = typeof body.prompt === "string" ? body.prompt : "";
  if (!AGENT_IDS.includes(agent) || !MODES.includes(mode)) {
    return NextResponse.json({ error: "Unknown agent or mode" }, { status: 400 });
  }
  try {
    const run = await runAgent({ agent, mode, prompt });
    return NextResponse.json({ run });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "The agent could not be started" },
      { status: 400 },
    );
  }
}
