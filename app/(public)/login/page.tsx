import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/blocks/LoginForm";
import { isSignedIn } from "@/server/auth";

export const metadata: Metadata = { title: "Sign in" };

const LoginPage = async () => {
  if (await isSignedIn()) redirect("/channel");

  return (
    <>
      <div className="space-y-2">
        <h1 className="font-serif text-3xl font-semibold tracking-tight">Sign in</h1>
        <p className="text-sm text-muted-foreground">
          We&rsquo;ll email you a one-time code. No password needed.
        </p>
      </div>
      <LoginForm />
      <p className="text-center text-sm text-muted-foreground">
        No account yet?{" "}
        <Link href="/waitlist" className="underline underline-offset-4 hover:text-foreground">
          Join the waitlist
        </Link>
      </p>
    </>
  );
};

export default LoginPage;
