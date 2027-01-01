"use client";

import Link from "next/link";
import { type ReactNode, useRef, useState } from "react";
import { setSetting, signOut } from "@/actions";
import { closeFeeds, firstVisible } from "@/lib/focus";
import type { Account } from "@/lib/types";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { ActionForm } from "../ui/form";
import { ShortcutKeys } from "./ShortcutKeys";

const wide = { variant: "outline", className: "w-full" } as const;

const SettingsLink = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link href={href} className="justify-self-start self-start text-sm underline underline-offset-4">
    {children}
  </Link>
);

// In the modal and on the page at /account
export const AccountSettings = ({ isAdmin, showCounts, shortcuts }: Omit<Account, "email">) => (
  <>
    <ActionForm
      action={() => setSetting("showCounts", !showCounts)}
      submit={showCounts ? "Hide unread counts" : "Show unread counts"}
      button={wide}
    >
      <p className="text-sm">
        {showCounts ? "Each feed shows how many articles are unread." : "Unread counts are hidden."}
      </p>
    </ActionForm>
    <ActionForm
      action={() => setSetting("shortcuts", !shortcuts)}
      submit={shortcuts ? "Turn off shortcuts" : "Turn on shortcuts"}
      button={wide}
    >
      <p className="text-sm">
        {shortcuts ? "Keyboard shortcuts while reading:" : "Keyboard shortcuts are off."}
      </p>
      {shortcuts && <ShortcutKeys />}
    </ActionForm>
    <SettingsLink href="/mute">Muted words</SettingsLink>
    <SettingsLink href="/opml">Import or export feeds</SettingsLink>
    {isAdmin && <SettingsLink href="/admin">Back office</SettingsLink>}
    <form action={signOut}>
      <Button {...wide}>Sign out</Button>
    </form>
  </>
);

export const SignedInAs = ({ email }: Pick<Account, "email">) => (
  <>
    Signed in as <bdi className="font-medium wrap-anywhere text-foreground">{email}</bdi>
  </>
);

export const AccountDialog = ({ email, ...settings }: Account) => {
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        ref={trigger}
        variant="ghost"
        size="sm"
        title={email}
        aria-haspopup="dialog"
        className="min-w-0 justify-start hover:bg-background/50"
        onClick={() => {
          closeFeeds();
          setOpen(true);
        }}
      >
        <span className="sr-only">Account settings: </span>
        <bdi className="truncate">{email}</bdi>
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Account"
        description={<SignedInAs email={email} />}
        className="max-w-sm gap-6"
        finalFocus={() => firstVisible(trigger.current, "feeds-button")}
      >
        <AccountSettings {...settings} />
        <SettingsLink href="/account#app-passwords">Connect a phone app</SettingsLink>
      </Dialog>
    </>
  );
};
