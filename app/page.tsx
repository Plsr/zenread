import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getUserId } from "@/lib/auth";

const LandingPage = async () => {
  const signedIn = Boolean(await getUserId());

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 p-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">zenread</h1>
        <p className="text-sm text-muted-foreground">A quiet RSS reader</p>
      </div>
      <Button asChild>
        {signedIn ? (
          <Link href="/channel">Go to your feeds</Link>
        ) : (
          <Link href="/login">Sign in</Link>
        )}
      </Button>
    </main>
  );
};

export default LandingPage;
