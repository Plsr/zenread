import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ImportForm } from "@/components/blocks/ImportForm";
import { getOpmlPage } from "@/data/services/pages/opmlPage.service";

export const metadata: Metadata = { title: "Import and export" };

const OpmlPage = async () => {
  const { data, error } = await getOpmlPage();

  if (error) {
    redirect("/login");
  }

  const { feedCount } = data;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-10 p-6 py-12">
      <div className="space-y-4">
        <Link
          href="/channel"
          className="inline-block text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          Back to feeds
        </Link>
        <h1 className="font-serif text-3xl font-semibold tracking-tight">
          Import and export
        </h1>
      </div>
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-semibold">Import feeds</h2>
          <p className="text-sm text-muted-foreground">
            Export an OPML file from your other reader and choose it here. Feeds
            you already have are skipped.
          </p>
        </div>
        <ImportForm />
      </section>
      <section className="space-y-1">
        <h2 className="font-semibold">Export feeds</h2>
        {feedCount > 0 ? (
          <a
            href="/opml/export"
            download
            className="text-sm underline underline-offset-4"
          >
            Download {feedCount} {feedCount === 1 ? "feed" : "feeds"} as OPML
          </a>
        ) : (
          <p className="text-sm text-muted-foreground">
            You have no feeds to export yet.
          </p>
        )}
      </section>
    </main>
  );
};

export default OpmlPage;
