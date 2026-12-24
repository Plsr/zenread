import { ReaderShell } from "@/components/blocks/ReaderShell";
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

  return <ReaderShell channelId={parseInt(channelId)}>{children}</ReaderShell>;
}
