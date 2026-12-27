import { ReaderShell } from "@/components/blocks/ReaderShell";
import { RssItemsList } from "@/components/blocks/RssItemsList";
import { getUserId } from "@/lib/auth";
import { redirect } from "next/navigation";

export default async function RSSReaderLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ channelId: string }>;
}) {
  const { channelId } = await params;
  if (!(await getUserId())) {
    redirect("/login");
  }

  const id = parseInt(channelId);

  return (
    <ReaderShell current={id} list={<RssItemsList channelId={id} />}>
      {children}
    </ReaderShell>
  );
}
