import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { feedName } from "@/components/blocks/feed";
import { MuteForm } from "@/components/blocks/MuteForm";
import { UnmuteButton } from "@/components/blocks/UnmuteButton";
import { getUserId } from "@/lib/auth";
import { getChannels } from "@/lib/database";
import { getMutes } from "@/lib/mutes";

export const metadata: Metadata = { title: "Muted words" };

const MutePage = async () => {
  if (!(await getUserId())) {
    redirect("/login");
  }

  const [channels, mutes] = await Promise.all([getChannels(), getMutes()]);
  const feeds = channels.map((channel) => ({
    id: channel.id,
    name: feedName(channel),
  }));

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-10 p-6 py-12">
      <div className="space-y-4">
        <Link
          href="/channel"
          className="inline-block text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          Back to feeds
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Muted words</h1>
        <p className="text-sm text-muted-foreground">
          Articles with one of these words in the title or text are hidden. Each
          list says how many, and can show them. Saved articles always stay
          visible.
        </p>
      </div>
      <MuteForm feeds={feeds} />
      <section className="space-y-2">
        <h2
          // UnmuteButton moves focus here once a word is gone.
          id="muted"
          tabIndex={-1}
          className="font-semibold outline-offset-4"
        >
          Your words
        </h2>
        {mutes.length === 0 && (
          <p className="text-sm text-muted-foreground">Nothing is muted yet.</p>
        )}
        <ul className="divide-y">
          {mutes.map(({ id, word, channel_id }) => (
            <li key={id} className="flex items-center gap-4 py-2">
              <div className="min-w-0 flex-1 text-sm wrap-anywhere">
                <bdi className="font-medium">{word}</bdi>
                <p className="text-muted-foreground">
                  <bdi>
                    {feeds.find((feed) => feed.id === channel_id)?.name ??
                      "All feeds"}
                  </bdi>
                </p>
              </div>
              <UnmuteButton id={id} word={word} />
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
};

export default MutePage;
