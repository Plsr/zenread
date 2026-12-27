import { redirect } from "next/navigation";
import { AddChannel } from "@/components/blocks/AddChannel";
import { ChannelsList } from "@/components/blocks/ChannelsList";
import { ReaderShell } from "@/components/blocks/ReaderShell";
import { RssItemsList } from "@/components/blocks/RssItemsList";
import { getFirstChannelPage } from "@/data/services/pages/firstChannelPage.service";
import SelectArticle from "./[channelId]/page";

const ChannelPage = async () => {
  const { data, error } = await getFirstChannelPage();

  if (error) {
    redirect("/login");
  }

  const { sidebar, channel } = data;

  if (!channel) {
    return (
      <div className="flex h-dvh flex-col lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
        <ChannelsList channels={sidebar} />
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
      sidebar={sidebar}
      current={channel.id}
      list={<RssItemsList channel={channel} />}
    >
      <SelectArticle />
    </ReaderShell>
  );
};

export default ChannelPage;
