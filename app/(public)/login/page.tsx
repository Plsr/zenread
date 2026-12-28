import type { Metadata } from "next";
import { LoginForm } from "@/components/blocks/LoginForm";

export const metadata: Metadata = { title: "Sign in" };

const LoginPage = () => {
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
