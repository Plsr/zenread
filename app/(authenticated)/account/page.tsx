import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { setShowCounts, signOut } from "@/actions";
import { Button } from "@/components/ui/button";
import { getAccountPage } from "@/data/services/app/(authenticated)/account/page.service";

export const metadata: Metadata = { title: "Account" };

const AccountPage = async () => {
  const page = await getAccountPage();

  if (!page) {
    redirect("/login");
  }

  const { email, showCounts } = page;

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
          <bdi className="font-medium wrap-anywhere text-foreground">{email}</bdi>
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
      <form action={signOut}>
        <Button variant="outline" className="w-full">
          Sign out
        </Button>
      </form>
    </main>
  );
};

export default AccountPage;
