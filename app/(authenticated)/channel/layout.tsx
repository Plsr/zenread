import { redirect } from "next/navigation";
import { ChannelsList } from "@/components/blocks/ChannelsList";
import { Shortcuts } from "@/components/blocks/Shortcuts";
import { getUserId } from "@/lib/auth";
import { getSettings } from "@/lib/database";

// Around all lists, so the sidebar stays as it is when moving between them.
// Below lg only one of list and article shows: an element marked data-article
// in the children hides the list.
export default async function ReaderLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!(await getUserId())) {
    redirect("/login");
  }

  const { shortcuts } = await getSettings();

  return (
    <div className="group/reader flex h-dvh flex-col overflow-hidden lg:grid lg:grid-cols-[15rem_22rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
      <ChannelsList />
      {children}
      {shortcuts && <Shortcuts />}
    </div>
  );
}
