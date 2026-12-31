import { redirect } from "next/navigation";
import { AddChannel } from "@/components/blocks/AddChannel";
import { requireUser } from "@/server/auth";
import { getChannels } from "@/server/channels";

export default async function ChannelPage() {
  const { id } = await requireUser();
  if ((await getChannels(id)).length > 0) redirect("/channel/all");

  return (
    <main className="sheet-flat flex min-h-0 flex-1 rounded-t-lg max-lg:border-x-0 max-lg:border-b-0 lg:my-3 lg:mr-3 lg:rounded-md flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="font-serif text-xl font-semibold">No subscriptions yet</h1>
      <p className="max-w-xs text-sm text-muted-foreground">
        Add the address of a website or feed to start reading.
      </p>
      <AddChannel />
    </main>
  );
}
