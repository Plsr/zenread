"use client";

import Link from "next/link";
import { useRef } from "react";
import { closeFeeds, returnFocus } from "@/lib/focus";
import type { Account } from "@/lib/types";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "../ui/dialog";
import { AccountSettings } from "./AccountSettings";

export const AccountDialog = ({ email, ...settings }: Account) => {
  const trigger = useRef<HTMLButtonElement>(null);

  return (
    <Dialog onOpenChange={(open) => open && closeFeeds()}>
      <DialogTrigger asChild>
        <Button
          ref={trigger}
          variant="ghost"
          size="sm"
          title={email}
          className="min-w-0 justify-start"
        >
          <span className="sr-only">Account settings: </span>
          <bdi className="truncate">{email}</bdi>
        </Button>
      </DialogTrigger>
      <DialogContent
        className="max-w-sm gap-6"
        onCloseAutoFocus={(event) => returnFocus(event, trigger.current)}
      >
        <DialogHeader>
          <DialogTitle>Account</DialogTitle>
          <DialogDescription>
            Signed in as{" "}
            <bdi className="font-medium wrap-anywhere text-foreground">{email}</bdi>
          </DialogDescription>
        </DialogHeader>
        <AccountSettings {...settings} />
        <Link
          href="/account#app-passwords"
          className="justify-self-start text-sm underline underline-offset-4"
        >
          Connect a phone app
        </Link>
      </DialogContent>
    </Dialog>
  );
};
