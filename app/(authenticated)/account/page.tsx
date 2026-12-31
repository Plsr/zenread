import type { Metadata } from "next";
import { AccountSettings, SignedInAs } from "@/components/blocks/AccountSettings";
import { AppPasswords } from "@/components/blocks/AppPasswords";
import { SubPage } from "@/components/blocks/SubPage";
import { getSettings, listAppPasswords } from "@/server/account";
import { requireUser } from "@/server/auth";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage() {
  const { id, email } = await requireUser();
  const [settings, passwords] = await Promise.all([getSettings(id), listAppPasswords(id)]);

  return (
    <SubPage title="Account" intro={<SignedInAs email={email} />} className="max-w-sm">
      <AccountSettings showCounts={settings.showCounts} shortcuts={settings.shortcuts} />
      <section className="space-y-4 border-t pt-6 text-sm text-muted-foreground">
        <h2
          // The focus moves here once a password is revoked.
          id="app-passwords"
          tabIndex={-1}
          className="text-base font-semibold text-foreground"
        >
          Phone apps
        </h2>
        <p>
          Apps that support the Google Reader API or FreshRSS can sync with zenread. Sign in there
          with your email address, an app password from here and this server address:
        </p>
        <p className="font-mono wrap-anywhere text-foreground select-all">
          {`${process.env.BETTER_AUTH_URL}/api/greader`}
        </p>
        <p>
          Revoking a password signs that app out. Once your saved articles reach 100 MB, an article
          you star in an app is not saved, and the app may not tell you.
        </p>
      </section>
      <AppPasswords passwords={passwords} />
    </SubPage>
  );
}
