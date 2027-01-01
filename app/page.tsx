import type { Viewport } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { isSignedIn } from "@/server/auth";

// The theme colours match --desk in globals.css.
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

export default async function LandingPage() {
  const signedIn = await isSignedIn();

  return (
    <main
      className="bg-desk font-serif flex min-h-dvh items-center justify-center p-3 sm:p-8"
    >
      <div
        className="sheet-flat rounded-md grid w-full max-w-xl lg:min-h-[38rem] lg:max-w-6xl lg:grid-cols-2"
      >
        <div
          className="flex flex-col gap-16 px-7 pt-8 pb-14 sm:px-12 sm:pt-12 lg:justify-between lg:p-16 border-b lg:border-r lg:border-b-0"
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
            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
              <Link
                href={signedIn ? "/channel" : "/waitlist"}
                className={buttonClass({ size: "lg", className: "text-base" })}
              >
                {signedIn ? "Go to your feeds" : "Join the waitlist"}
              </Link>
              {!signedIn && (
                <Link href="/login" className="underline underline-offset-4">
                  Sign in
                </Link>
              )}
            </div>
          </div>
        </div>
        <div
          className="flex flex-col justify-end px-7 pt-14 pb-10 sm:px-12 sm:pb-12 lg:p-16"
        >
          <ul className="space-y-5 text-xl sm:text-2xl">
            {features.map((feature) => (
              <li key={feature}>{feature}</li>
            ))}
          </ul>
        </div>
      </div>
    </main>
  );
}
