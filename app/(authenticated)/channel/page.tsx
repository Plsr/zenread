import { redirect } from "next/navigation";
import { AddChannel } from "@/components/blocks/AddChannel";
import { ChannelsList } from "@/components/blocks/ChannelsList";
import { ReaderShell } from "@/components/blocks/ReaderShell";
import { RssItemsList } from "@/components/blocks/RssItemsList";
import { getUserId } from "@/lib/auth";
import { getChannels } from "@/lib/database";
import SelectArticle from "./[channelId]/page";

const ChannelPage = async () => {
  if (!(await getUserId())) {
    redirect("/login");
  }

  const channels = await getChannels();

  if (channels.length === 0) {
    return (
      <div className="flex h-dvh flex-col lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
        <ChannelsList />
        <main className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
          <h1 className="text-lg font-semibold">No subscriptions yet</h1>
          <p className="max-w-xs text-sm text-muted-foreground">
            Add the address of a website or feed to start reading.
          </p>
          <AddChannel />
        </main>
      </div>
    );
  }

  return (
    <ReaderShell
      current={channels[0].id}
      list={<RssItemsList channelId={channels[0].id} />}
    >
      <SelectArticle />
    </ReaderShell>
  );
};

export default ChannelPage;
