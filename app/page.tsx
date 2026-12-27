import type { Viewport } from "next";
import { Literata } from "next/font/google";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getLandingPage } from "@/data/services/pages/landingPage.service";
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
  "Simple, beautiful reader",
  "Subscribe to your favorite feeds",
  "Save favorites",
];

const LandingPage = async () => {
  const { data } = await getLandingPage();
  const { name, email } = data.operator;
  const link = "underline underline-offset-4 hover:text-foreground";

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
              {data.signedIn ? (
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
          <ul className="space-y-5 text-xl sm:text-2xl">
            {features.map((feature) => (
              <li key={feature}>{feature}</li>
            ))}
          </ul>
          <footer className="mt-12 space-y-1 text-sm text-muted-foreground wrap-anywhere">
            {(name || email) && (
              <p>
                {name && <>Run by {name}. </>}
                {email && (
                  <>
                    Questions or abuse reports:{" "}
                    <a href={`mailto:${email}`} className={link}>
                      {email}
                    </a>
                  </>
                )}
              </p>
            )}
            <p>
              <Link href="/privacy" className={link}>
                Privacy
              </Link>
            </p>
          </footer>
        </div>
      </div>
    </main>
  );
};

export default LandingPage;
