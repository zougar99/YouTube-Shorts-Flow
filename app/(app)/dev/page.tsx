import { DevAgent } from "@/components/DevAgent";
import { PageHeader } from "@/components/ui";
import { detectAgents } from "@/lib/agent";
import { maskKey } from "@/lib/ai";
import { env } from "@/lib/env";
import { MCP_TOOLS } from "@/lib/mcp";
import { listAgentRuns } from "@/lib/store";

export const dynamic = "force-dynamic";

export const metadata = { title: "Dev Agent" };

export default async function DevPage(props: {
  searchParams: Promise<{ prompt?: string }>;
}) {
  const { prompt } = await props.searchParams;
  // Detection is cheap (a --version call per CLI): always show what is installed.
  const [agents, runs] = await Promise.all([detectAgents(), listAgentRuns(10)]);

  return (
    <>
      <PageHeader
        title="Dev Agent"
        description="Link a coding agent to this project: run it from the browser or connect it through the built-in MCP server."
      />
      <DevAgent
        enabled={env.enableDevAgent}
        agents={agents}
        runs={runs}
        initialPrompt={(prompt ?? "").slice(0, 8000)}
        mcp={{
          tokenRequired: Boolean(env.mcpToken),
          tokenHint: maskKey(env.mcpToken),
          tools: MCP_TOOLS.map((tool) => ({ name: tool.name, description: tool.description })),
        }}
      />
    </>
  );
}
