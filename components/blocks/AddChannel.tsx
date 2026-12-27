"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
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
  // Opening the added feed replaces this component, button included, so focus
  // moves to the new feed list instead of getting lost.
  const wasOpened = useRef(false);
  useEffect(
    () => () => {
      if (wasOpened.current && document.activeElement === document.body) {
        document.getElementById("feeds")?.focus();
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
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button>Add feed</Button>
      </DialogTrigger>
      <DialogContent>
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
