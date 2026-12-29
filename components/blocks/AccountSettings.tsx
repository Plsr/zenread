import Link from "next/link";
import { setShortcuts, setShowCounts, signOut } from "@/actions";
import type { Account } from "@/lib/types";
import { Button } from "../ui/button";
import { ShortcutKeys } from "./ShortcutKeys";

// In the modal and on the page at /account
export const AccountSettings = ({
  showCounts,
  shortcuts,
}: Omit<Account, "email">) => (
  <>
    <form action={setShowCounts.bind(null, !showCounts)} className="space-y-3">
      <p className="text-sm">
        {showCounts
          ? "Each feed shows how many articles are unread."
          : "Unread counts are hidden."}
      </p>
      <Button variant="outline" className="w-full">
        {showCounts ? "Hide unread counts" : "Show unread counts"}
      </Button>
    </form>
    <form action={setShortcuts.bind(null, !shortcuts)} className="space-y-3">
      <p className="text-sm">
        {shortcuts
          ? "Keyboard shortcuts while reading:"
          : "Keyboard shortcuts are off."}
      </p>
      {shortcuts && <ShortcutKeys />}
      <Button variant="outline" className="w-full">
        {shortcuts ? "Turn off shortcuts" : "Turn on shortcuts"}
      </Button>
    </form>
    <Link
      href="/mute"
      className="justify-self-start self-start text-sm underline underline-offset-4"
    >
      Muted words
    </Link>
    <Link
      href="/opml"
      className="justify-self-start self-start text-sm underline underline-offset-4"
    >
      Import or export feeds
    </Link>
    <form action={signOut}>
      <Button variant="outline" className="w-full">
        Sign out
      </Button>
    </form>
  </>
);
