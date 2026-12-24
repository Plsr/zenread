import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { setShortcuts, setShowCounts, signOut } from "@/actions";
import { DeleteAccountForm } from "@/components/blocks/DeleteAccountForm";
import { ShortcutKeys } from "@/components/blocks/ShortcutKeys";
import { Button } from "@/components/ui/button";
import { getUser } from "@/lib/auth";
import { getSettings } from "@/lib/database";

export const metadata: Metadata = { title: "Account" };

const AccountPage = async () => {
  const user = await getUser();

  if (!user) {
    redirect("/login");
  }

  const { showCounts, shortcuts } = await getSettings();

  return (
    <main className="mx-auto flex w-full max-w-sm flex-col gap-8 p-6 lg:pt-16">
      <Link
        href="/channel"
        className="self-start text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
      >
        Back to feeds
      </Link>
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Account</h1>
        <p className="text-sm text-muted-foreground">
          Signed in as{" "}
          <bdi className="font-medium wrap-anywhere text-foreground">{user.email}</bdi>
        </p>
      </div>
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
        className="self-start text-sm underline underline-offset-4"
      >
        Muted words
      </Link>
      <form action={signOut}>
        <Button variant="outline" className="w-full">
          Sign out
        </Button>
      </form>
      <section className="space-y-4 border-t pt-6">
        <div className="space-y-2">
          <h2 className="font-semibold">Delete account</h2>
          <p id="delete-description" className="text-sm text-muted-foreground">
            This deletes your account, all your feeds and your saved articles, on
            every device. It cannot be undone.
          </p>
        </div>
        <DeleteAccountForm />
      </section>
      <Link
        href="/privacy"
        className="self-start text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
      >
        Privacy
      </Link>
    </main>
  );
};

export default AccountPage;
