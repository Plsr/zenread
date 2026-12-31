import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { OtpForm } from "@/components/blocks/OtpForm";
import { EMAIL_COOKIE } from "@/server/auth";

export const metadata: Metadata = { title: "Enter code" };

export default async function VerifyOtpPage() {
  const email = (await cookies()).get(EMAIL_COOKIE)?.value;
  if (!email) redirect("/channel"); // goes on to /login if nobody is signed in

  return (
    <>
      <div className="space-y-2">
        <h1 className="font-serif text-3xl font-semibold tracking-tight">Check your email</h1>
        <p className="text-sm text-muted-foreground">
          Enter the code we sent to{" "}
          <bdi className="font-medium wrap-anywhere text-foreground">{email}</bdi>.
        </p>
      </div>
      <OtpForm email={email} />
      <Link
        href="/login"
        className="self-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
      >
        Use a different email
      </Link>
    </>
  );
}
