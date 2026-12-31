import type { Metadata } from "next";
import { MuteForm } from "@/components/blocks/MuteForm";
import { RemoveButton } from "@/components/blocks/RemoveButton";
import { SubPage } from "@/components/blocks/SubPage";
import { unmute } from "@/actions";
import { requireUser } from "@/server/auth";
import { getChannels } from "@/server/channels";
import { getMutes } from "@/server/mutes";

export const metadata: Metadata = { title: "Muted words" };

export default async function MutePage() {
  const { id } = await requireUser();
  const [channels, mutes] = await Promise.all([getChannels(id), getMutes(id)]);
  const names = new Map(channels.map(({ id, name }) => [id, name]));

  return (
    <SubPage
      title="Muted words"
      intro="Articles with one of these words in the title or text are hidden. Each list says how many, and can show them. Saved articles always stay visible."
    >
      <MuteForm feeds={channels.map(({ id, name }) => ({ id, name }))} />
      <section className="space-y-2">
        <h2
          // The focus moves here once a word is gone.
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
                  <bdi>{channel_id === null ? "All feeds" : names.get(channel_id)}</bdi>
                </p>
              </div>
              <RemoveButton
                variant="outline"
                aria-label={`Remove ${word}`}
                action={unmute.bind(null, id)}
                focusAfter="muted"
              >
                Remove
              </RemoveButton>
            </li>
          ))}
        </ul>
      </section>
    </SubPage>
  );
}
