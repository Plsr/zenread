import type { Metadata } from "next";
import { HighlightsList } from "@/components/blocks/HighlightsList";
import { ScrollArea } from "@/components/ui/scroll-area";
import { requireUser } from "@/server/auth";
import { listHighlights } from "@/server/highlights";

export const metadata: Metadata = { title: "Highlights" };

export default async function HighlightsPage() {
  const { id } = await requireUser();

  return (
    <main className="sheet-flat flex min-h-0 flex-1 flex-col rounded-t-lg max-lg:border-x-0 max-lg:border-b-0 lg:my-3 lg:mr-3 lg:rounded-md">
      <ScrollArea>
        <HighlightsList articles={await listHighlights(id)} />
      </ScrollArea>
    </main>
  );
}
