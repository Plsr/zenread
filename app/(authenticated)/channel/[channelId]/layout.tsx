import { ReaderShell } from "@/components/blocks/ReaderShell";
import { RssItemsList } from "@/components/blocks/RssItemsList";
import { getChannelLayout } from "@/data/services/pages/channelLayout.service";
import { redirect } from "next/navigation";

export default async function RSSReaderLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ channelId: string }>;
}) {
  const id = parseInt((await params).channelId);
  const { data, error } = await getChannelLayout(id);

  if (error) {
    redirect("/login");
  }

  return (
    <ReaderShell
      sidebar={data.sidebar}
      current={id}
      list={<RssItemsList channel={data.channel} />}
    >
      {children}
    </ReaderShell>
  );
}
