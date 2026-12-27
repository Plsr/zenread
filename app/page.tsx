import type { Viewport } from "next";
import { Literata } from "next/font/google";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getUserId } from "@/lib/auth";
import { cn } from "@/lib/utils";
import styles from "./page.module.css";

const literata = Literata({ subsets: ["latin"], axes: ["opsz"] });

// The theme colours match the desk in page.module.css.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#e4dfd8" },
    { media: "(prefers-color-scheme: dark)", color: "#131210" },
  ],
};

const features = [
  {
    title: "Add a site by its address",
    text: "zenread finds the feed. Coming from another reader? Import your list as an OPML file.",
  },
  {
    title: "Read it all, or by folder",
    text: "See every feed in one list, newest first, or sort your feeds into folders.",
  },
  {
    title: "Search your articles",
    text: "Find an article by its title or text, whichever feed it came from.",
  },
  {
    title: "Mute words",
    text: "Hide articles that mention a word or phrase, in one feed or in all of them.",
  },
  {
    title: "Sync with reader apps",
    text: "Connect an app that supports the Google Reader API and keep reading on your phone.",
  },
];

const LandingPage = async () => {
  const signedIn = Boolean(await getUserId());

  return (
    <main
      className={cn(
        literata.className,
        styles.desk,
        "flex min-h-dvh items-center justify-center p-3 sm:p-8"
      )}
    >
      <div
        className={cn(
          styles.sheet,
          "grid w-full max-w-xl lg:min-h-[38rem] lg:max-w-6xl lg:grid-cols-2"
        )}
      >
        <div
          className={cn(
            styles.front,
            "flex flex-col gap-16 px-7 pt-8 pb-14 sm:px-12 sm:pt-12 lg:justify-between lg:p-16"
          )}
        >
          <p className="text-lg font-medium">zenread</p>
          <div>
            <h1 className="text-[2.5rem] leading-[1.08] tracking-[-0.02em] sm:text-6xl sm:leading-[1.04]">
              Read what’s new, then put it down.
            </h1>
            <p className="mt-6 max-w-[36ch] text-lg leading-relaxed text-muted-foreground">
              zenread is a quiet RSS reader. It gathers new articles from the
              sites you follow.
            </p>
            <Button asChild size="lg" className="mt-9 rounded-[3px] text-base">
              {signedIn ? (
                <Link href="/channel">Go to your feeds</Link>
              ) : (
                <Link href="/login">Sign in</Link>
              )}
            </Button>
          </div>
        </div>
        <div
          className={cn(
            styles.back,
            "flex flex-col justify-end px-7 pt-14 pb-10 sm:px-12 sm:pb-12 lg:p-16"
          )}
        >
          <ul className="space-y-7">
            {features.map(({ title, text }) => (
              <li key={title}>
                <h2 className="text-xl font-medium">{title}</h2>
                <p className="mt-1 max-w-[44ch] leading-relaxed text-muted-foreground">
                  {text}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </main>
  );
};

export default LandingPage;
