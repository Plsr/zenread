import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ReaderShell } from "@/components/blocks/ReaderShell";
import { SavedItemsList } from "@/components/blocks/SavedItemsList";
import { getSavedLayout } from "@/data/services/app/(authenticated)/channel/saved/layout.service";

export const metadata: Metadata = { title: "Saved" };

export default async function SavedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const layout = await getSavedLayout();

  if (!layout) {
    redirect("/login");
  }

  return (
    <ReaderShell
      channels={layout.channels}
      current="saved"
      list={<SavedItemsList items={layout.items} />}
    >
      {children}
    </ReaderShell>
  );
}
