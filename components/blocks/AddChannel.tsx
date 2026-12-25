"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { closeFeeds, focusFirst } from "@/lib/focus";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "../ui/dialog";
import { AddChannelForm } from "./AddChannelForm";

export const AddChannel = () => {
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
      <DialogTrigger asChild>
        <Button ref={trigger}>Add feed</Button>
      </DialogTrigger>
      <DialogContent
        onCloseAutoFocus={(event) => {
          // The button is out of sight if the feeds were a popover.
          event.preventDefault();
          trigger.current?.focus();
          if (document.activeElement !== trigger.current) {
            focusFirst("feeds-button");
          }
        }}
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
