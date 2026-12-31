import type { Metadata } from "next";
import { ImportForm } from "@/components/blocks/ImportForm";
import { SubPage } from "@/components/blocks/SubPage";
import { requireUser } from "@/server/auth";
import { getChannels } from "@/server/channels";

export const metadata: Metadata = { title: "Import and export" };

export default async function OpmlPage() {
  const { id } = await requireUser();
  const { length } = await getChannels(id);

  return (
    <SubPage title="Import and export">
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-semibold">Import feeds</h2>
          <p className="text-sm text-muted-foreground">
            Export an OPML file from your other reader and choose it here. Feeds you already have
            are skipped.
          </p>
        </div>
        <ImportForm />
      </section>
      <section className="space-y-1">
        <h2 className="font-semibold">Export feeds</h2>
        {length > 0 ? (
          <a href="/opml/export" download className="text-sm underline underline-offset-4">
            Download {length} {length === 1 ? "feed" : "feeds"} as OPML
          </a>
        ) : (
          <p className="text-sm text-muted-foreground">You have no feeds to export yet.</p>
        )}
      </section>
    </SubPage>
  );
}
