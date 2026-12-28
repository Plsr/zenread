"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { closeFeeds, firstVisible, focusFirst } from "@/lib/focus";
import { Button, type ButtonProps } from "../ui/button";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "../ui/dialog";
import { AddChannelForm } from "./AddChannelForm";

export const AddChannel = ({ variant }: Pick<ButtonProps, "variant">) => {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  // With the first feed the empty page goes away, button included, so focus
  // moves to the new feed list instead of getting lost.
  const wasOpened = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(
    () => () => {
      if (wasOpened.current && document.activeElement === document.body) {
        focusFirst("feeds", "feeds-button");
      }
    },
    []
  );
  const openFeed = useCallback(
    (channelId: number) => {
      setOpen(false);
      router.push(`/channel/${channelId}`);
    },
    [router]
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        wasOpened.current = next;
        if (next) closeFeeds();
        setOpen(next);
      }}
    >
      <DialogTrigger render={<Button ref={trigger} variant={variant} />}>
        Add feed
      </DialogTrigger>
      <DialogContent
        // On touch screens the dialog would take the focus itself.
        initialFocus="#feedUrl"
        finalFocus={() => firstVisible(trigger.current, "feeds-button")}
      >
        <DialogHeader>
          <DialogTitle>Add feed</DialogTitle>
          <DialogDescription>
            Paste the address of a website or its feed to subscribe.
          </DialogDescription>
        </DialogHeader>
        {/* Unmounts on close, so the form is fresh every time. */}
        <AddChannelForm onSuccess={openFeed} />
        <Link
          href="/opml"
          className="justify-self-start text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          Import or export feeds
        </Link>
      </DialogContent>
    </Dialog>
  );
};
