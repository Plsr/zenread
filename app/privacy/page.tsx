import type { Metadata } from "next";
import Link from "next/link";
import { getPrivacyPage } from "@/data/services/pages/privacyPage.service";

export const metadata: Metadata = { title: "Privacy" };

// Must match what the code stores. Update it together with lib/db/schema.sql.
const PrivacyPage = async () => {
  const { data } = await getPrivacyPage();
  const { name, email } = data;
  const link = "underline underline-offset-4";

  return (
    <main className="mx-auto max-w-prose space-y-6 px-6 py-10 text-sm leading-relaxed [&_h2]:mb-2 [&_h2]:text-base [&_h2]:font-semibold [&_li]:mb-1 [&_ul]:list-disc [&_ul]:pl-5">
      <Link href="/" className="block font-semibold">
        zenread
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">Privacy</h1>
      <section>
        <h2>What is stored</h2>
        <ul>
          <li>Your email address, to sign you in.</li>
          <li>
            The feeds you follow, when you added them, the names you give them,
            and the folders you put them in.
          </li>
          <li>
            Which articles you have read or saved, and your settings, such as
            whether unread counts are shown.
          </li>
          <li>The words you mute.</li>
          <li>
            For each phone app you connect, the name you give it and when you
            added it. Its password is stored only in a form that cannot be read.
          </li>
          <li>When you created your account, and when you signed in for as long as that sign-in is valid.</li>
          <li>
            Your network address, for up to a day after you ask for or enter a
            sign-in code, or an app tries to sign in with a wrong password, to
            limit abuse. It is not linked to your account.
          </li>
          <li>
            The address a sign-in code was requested for, for up to a day, even
            if no account is created.
          </li>
        </ul>
      </section>
      <section>
        <h2>Cookies</h2>
        <p>
          One cookie keeps you signed in for up to 30 days. Another remembers
          your email address while you enter the code. There are no analytics or
          advertising cookies.
        </p>
      </section>
      <section>
        <h2>Who else is involved</h2>
        <ul>
          <li>An email provider delivers the sign-in codes.</li>
          <li>
            zenread fetches feeds, and full articles if you ask for them, from
            its own server, so publishers do not learn who reads them.
          </li>
          <li>
            Images in an article load directly from the publisher, who can then
            see your network address.
          </li>
        </ul>
      </section>
      <section>
        <h2>Deleting your data</h2>
        <p>
          You can remove feeds at any time, and delete your account on the{" "}
          <Link href="/account" className={link}>
            account page
          </Link>
          . That removes your email address, feeds, folders, read and saved articles,
          muted words, app passwords, settings and sign-ins from the database at once. Backups may hold a copy until they are replaced.
        </p>
      </section>
      {(name || email) && (
        <section>
          <h2>Contact</h2>
          <p>
            {name && <>zenread is run by {name}. </>}
            {email && (
              <a href={`mailto:${email}`} className={`wrap-anywhere ${link}`}>
                {email}
              </a>
            )}
          </p>
        </section>
      )}
    </main>
  );
};

export default PrivacyPage;
