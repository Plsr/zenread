import type { Viewport } from "next";
import { redirect } from "next/navigation";
import { ChannelsList } from "@/components/blocks/ChannelsList";
import { KeptLists } from "@/components/blocks/KeptLists";
import { Shortcuts } from "@/components/blocks/Shortcuts";
import { getReaderLayout } from "@/data/services/pages/readerLayout.service";

// The theme colours match --desk in globals.css.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#e4dfd8" },
    { media: "(prefers-color-scheme: dark)", color: "#131210" },
  ],
};

// Around all lists, so the sidebar stays as it is when moving between them.
// Below lg only one of list and article shows: an element marked data-article
// in the children hides the list.
export default async function ReaderLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { data, error } = await getReaderLayout();

  if (error) {
    redirect("/login");
  }

  return (
    <div className="group/reader flex h-dvh flex-col overflow-hidden bg-desk lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
      <ChannelsList sidebar={data} />
      <KeptLists version={data.listsVersion}>{children}</KeptLists>
      {data.account.shortcuts && <Shortcuts />}
    </div>
  );
}
