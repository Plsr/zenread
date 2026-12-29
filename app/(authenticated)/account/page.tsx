import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountSettings } from "@/components/blocks/AccountSettings";
import { AppPasswords } from "@/components/blocks/AppPasswords";
import { DeleteAccountForm } from "@/components/blocks/DeleteAccountForm";
import { getAccountPage } from "@/data/services/pages/accountPage.service";

export const metadata: Metadata = { title: "Account" };

const AccountPage = async () => {
  const { data, error } = await getAccountPage();

  if (error) {
    redirect("/login");
  }

  const { email, showCounts, shortcuts, appPasswords, appServer } = data;

  return (
    <main className="mx-auto flex w-full max-w-sm flex-col gap-8 p-6 lg:pt-16">
      <Link
        href="/channel"
        className="self-start text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
      >
        Back to feeds
      </Link>
      <div className="space-y-2">
        <h1 className="font-serif text-3xl font-semibold tracking-tight">Account</h1>
        <p className="text-sm text-muted-foreground">
          Signed in as{" "}
          <bdi className="font-medium wrap-anywhere text-foreground">{email}</bdi>
        </p>
      </div>
      <AccountSettings showCounts={showCounts} shortcuts={shortcuts} />
      <section className="space-y-4 border-t pt-6">
        <div className="space-y-2">
          <h2
            // AppPasswords moves focus here once a password is revoked.
            id="app-passwords"
            tabIndex={-1}
            className="font-semibold"
          >
            Phone apps
          </h2>
          <p className="text-sm text-muted-foreground">
            Apps that support the Google Reader API or FreshRSS can sync with
            zenread. Sign in there with your email address, an app password from
            here and this server address:
          </p>
          <p className="font-mono text-sm wrap-anywhere select-all">
            {appServer}
          </p>
          <p className="text-sm text-muted-foreground">
            Revoking a password signs that app out. Once your saved articles
            reach 100 MB, an article you star in an app is not saved, and the
            app may not tell you.
          </p>
        </div>
        <AppPasswords passwords={appPasswords} />
      </section>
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
