import type { Viewport } from "next";
import type { ReactNode } from "react";
import { ChannelsList } from "@/components/blocks/ChannelsList";
import { KeptLists } from "@/components/blocks/KeptLists";
import { Shortcuts } from "@/components/blocks/Shortcuts";
import { requireUser } from "@/server/auth";
import { getSidebar } from "@/server/channels";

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
export default async function ReaderLayout({ children }: { children: ReactNode }) {
  const sidebar = await getSidebar(await requireUser());

  return (
    <div className="group/reader flex h-dvh flex-col overflow-hidden bg-desk lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
      <ChannelsList sidebar={sidebar} />
      <KeptLists version={sidebar.listsVersion}>{children}</KeptLists>
      {sidebar.account.shortcuts && <Shortcuts />}
    </div>
  );
}
