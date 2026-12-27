import { ReaderShell } from "@/components/blocks/ReaderShell";
import { RssItemsList } from "@/components/blocks/RssItemsList";
import { getChannelLayout } from "@/data/services/app/(authenticated)/channel/[channelId]/layout.service";
import { redirect } from "next/navigation";

export default async function RSSReaderLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ channelId: string }>;
}) {
  const id = parseInt((await params).channelId);
  const layout = await getChannelLayout(id);

  if (!layout) {
    redirect("/login");
  }

  return (
    <ReaderShell
      channels={layout.channels}
      current={id}
      list={<RssItemsList channel={layout.channel} />}
    >
      {children}
    </ReaderShell>
  );
}
