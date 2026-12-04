import { Sparkles } from "lucide-react";
import { AiStudio } from "@/components/AiStudio";
import { Alert, PageHeader } from "@/components/ui";
import { AI_LANGUAGES } from "@/lib/ai-skills";
import { getActiveAiConnection } from "@/lib/store";
import { fetchChannelSummary, fetchUploads } from "@/lib/youtube";

export const dynamic = "force-dynamic";

export const metadata = { title: "AI Studio" };

export default async function AiPage() {
  const [connection, channel, uploads] = await Promise.all([
    getActiveAiConnection(),
    fetchChannelSummary().catch(() => null),
    fetchUploads(40).catch(() => []),
  ]);

  return (
    <>
      <PageHeader
        title="AI Studio"
        description="Titles, descriptions, clip ideas and a channel analyst powered by the LLM provider of your choice."
      />
      {!connection ? (
        <Alert
          tone="warn"
          icon={<Sparkles className="h-4 w-4" />}
          title="No AI provider is active"
          description="Add one in Settings → AI: any OpenAI-compatible endpoint (FreeLLMAPI, OpenCode Zen, OpenRouter, Ollama…), Anthropic or Gemini."
          className="mb-6"
        />
      ) : null}
      <AiStudio
        videos={uploads}
        channelTitle={channel?.title}
        configured={Boolean(connection)}
        providerName={connection?.name}
        languages={AI_LANGUAGES}
      />
    </>
  );
}
