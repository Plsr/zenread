import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ReaderShell } from "@/components/blocks/ReaderShell";
import { SavedItemsList } from "@/components/blocks/SavedItemsList";
import { getUserId } from "@/lib/auth";

export const metadata: Metadata = { title: "Saved" };

export default async function SavedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!(await getUserId())) {
    redirect("/login");
  }

  return (
    <ReaderShell current="saved" list={<SavedItemsList />}>
      {children}
    </ReaderShell>
  );
}
