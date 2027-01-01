import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { WaitlistForm } from "@/components/blocks/WaitlistForm";
import { isSignedIn } from "@/server/auth";

export const metadata: Metadata = { title: "Join the waitlist" };

export default async function WaitlistPage() {
  if (await isSignedIn()) redirect("/channel");

  return (
    <>
      <div className="space-y-2">
        <h1 className="font-serif text-3xl font-semibold tracking-tight">Join the waitlist</h1>
        <p className="text-sm text-muted-foreground">
          zenread isn&rsquo;t open to everyone yet. New accounts are added by hand.
        </p>
      </div>
      <WaitlistForm />
      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="underline underline-offset-4 hover:text-foreground">
          Sign in
        </Link>
      </p>
    </>
  );
}
