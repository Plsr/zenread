import type { Metadata } from "next";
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
    </>
  );
};

export default LoginPage;
