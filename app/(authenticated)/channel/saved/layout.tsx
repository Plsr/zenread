import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ReaderShell } from "@/components/blocks/ReaderShell";
import { SavedItemsList } from "@/components/blocks/SavedItemsList";
import { getSavedLayout } from "@/data/services/pages/savedLayout.service";

export const metadata: Metadata = { title: "Saved" };

export default async function SavedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { data, error } = await getSavedLayout();

  if (error) {
    redirect("/login");
  }

  return (
    <ReaderShell
      sidebar={data.sidebar}
      current="saved"
      list={<SavedItemsList articles={data.articles} />}
    >
      {children}
    </ReaderShell>
  );
}
