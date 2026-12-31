"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { addChannel } from "@/actions";
import type { FeedLink } from "@/lib/feeds/discover";
import { closeFeeds, firstVisible } from "@/lib/focus";
import { Button, type ButtonProps } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { ActionForm } from "../ui/form";
import { Field, Input } from "../ui/input";

const Choices = ({ feeds }: { feeds: FeedLink[] }) => (
  <fieldset className="grid min-w-0 gap-2">
    <legend className="mb-2 text-sm font-medium">This site has several feeds. Choose one:</legend>
    {feeds.map(({ url, title }, index) => (
      <label
        key={url}
        className="flex min-w-0 items-start gap-3 rounded-md border p-3 text-sm wrap-anywhere has-checked:bg-accent"
      >
        <input
          type="radio"
          name="feedUrl"
          value={url}
          defaultChecked={index === 0}
          autoFocus={index === 0} // the address field had the focus and is gone now
          className="mt-0.5 size-4 shrink-0 accent-primary"
        />
        <span className="min-w-0">
          <bdi className="block">{title}</bdi>
          {title !== url && <span className="block text-xs text-muted-foreground">{url}</span>}
        </span>
      </label>
    ))}
  </fieldset>
);

const AddChannelForm = ({ onAdded }: { onAdded: (channelId: number) => void }) => {
  const [address, setAddress] = useState("");
  const [choices, setChoices] = useState<FeedLink[] | null>(null);

  return (
    <ActionForm
      key={choices ? "choices" : "address"}
      action={addChannel}
      onSuccess={(result) =>
        result.kind === "added" ? onAdded(result.channelId) : setChoices(result.feeds)
      }
      submit="Add feed"
      pendingLabel="Adding…"
      buttons={
        choices && (
          <Button type="button" variant="ghost" onClick={() => setChoices(null)}>
            Back
          </Button>
        )
      }
    >
      {(invalid) =>
        choices ? (
          <Choices feeds={choices} />
        ) : (
          <Field id="feedUrl" label="Website or feed address">
            {/* Not type="url", which refuses "example.com". */}
            <Input
              id="feedUrl"
              name="feedUrl"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              autoFocus
              placeholder="example.com"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              {...invalid}
            />
          </Field>
        )
      }
    </ActionForm>
  );
};

export const AddChannel = ({ variant }: Pick<ButtonProps, "variant">) => {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  // With the first feed the empty page goes away, button included, so focus
  // moves to the new feed list instead of getting lost.
  const wasOpened = useRef(false);
  useEffect(
    () => () => {
      if (wasOpened.current && document.activeElement === document.body) {
        firstVisible("feeds", "feeds-button")?.focus();
      }
    },
    []
  );

  return (
    <>
      <Button
        ref={trigger}
        variant={variant}
        aria-haspopup="dialog"
        onClick={() => {
          wasOpened.current = true;
          closeFeeds();
          setOpen(true);
        }}
      >
        Add feed
      </Button>
      <Dialog
        open={open}
        onOpenChange={(open) => {
          wasOpened.current = open;
          setOpen(open);
        }}
        title="Add feed"
        description="Paste the address of a website or its feed to subscribe."
        initialFocus="#feedUrl" // on touch screens the dialog would take the focus itself
        finalFocus={() => firstVisible(trigger.current, "feeds-button")}
      >
        {/* Unmounts on close, so the form is fresh every time. */}
        <AddChannelForm
          onAdded={(channelId) => {
            setOpen(false);
            router.push(`/channel/${channelId}`);
          }}
        />
        <Link
          href="/opml"
          className="justify-self-start text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          Import or export feeds
        </Link>
      </Dialog>
    </>
  );
};
