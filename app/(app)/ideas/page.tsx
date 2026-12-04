import { IdeasBoard } from "@/components/IdeasBoard";
import { PageHeader } from "@/components/ui";
import { BACKLOG } from "@/lib/ideas";
import { getActiveAiConnection, listIdeas } from "@/lib/store";

export const dynamic = "force-dynamic";

export const metadata = { title: "Ideas" };

export default async function IdeasPage() {
  const [ideas, connection] = await Promise.all([listIdeas(), getActiveAiConnection()]);

  return (
    <>
      <PageHeader
        title="Ideas"
        description="Write what you want to change or add. Mix it with the suggestions, keep what fits, then start it."
      />
      <IdeasBoard initialIdeas={ideas} backlog={BACKLOG} aiConfigured={Boolean(connection)} />
    </>
  );
}
