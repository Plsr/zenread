import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountSettings } from "@/components/blocks/AccountSettings";
import { getAccountPage } from "@/data/services/pages/accountPage.service";

export const metadata: Metadata = { title: "Account" };

const AccountPage = async () => {
  const { data, error } = await getAccountPage();

  if (error) {
    redirect("/login");
  }

  const { email, showCounts, shortcuts } = data;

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
      <AccountSettings showCounts={showCounts} shortcuts={shortcuts} />
    </main>
  );
};

export default AccountPage;
