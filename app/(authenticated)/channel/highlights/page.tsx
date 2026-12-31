import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { HighlightsList } from "@/components/blocks/HighlightsList";
import { ScrollArea } from "@/components/ui/scroll-area";
import { getHighlightsPage } from "@/data/services/pages/highlightsPage.service";

export const metadata: Metadata = { title: "Highlights" };

const HighlightsPage = async () => {
  const { data, error } = await getHighlightsPage();
  if (error) {
    redirect("/login");
  }

  return (
    <main className="sheet-flat flex min-h-0 flex-1 flex-col rounded-t-lg max-lg:border-x-0 max-lg:border-b-0 lg:my-3 lg:mr-3 lg:rounded-md">
      <ScrollArea>
        <HighlightsList articles={data} />
      </ScrollArea>
    </main>
  );
};

export default HighlightsPage;
