"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

// Shown when a page or a Server Action fails, for example without a connection.
export default function ErrorPage({
  error,
  reset,
  retry,
}: {
  error: unknown;
  reset: () => void;
  retry: () => void;
}) {
  // Errors from the server have a digest and need a new answer from it. Others
  // happened in the browser. There, retry would end on the browser's own
  // offline page, while reset shows the page again without a request.
  const failedOnServer = error instanceof Error && "digest" in error;

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col items-start justify-center gap-4 p-6">
      <div role="alert" className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          That did not work
        </h1>
        <p className="text-sm text-muted-foreground">
          Check your internet connection and try again. If you were filling in a
          form, you may have to start over.
        </p>
      </div>
      {/* Whatever had the focus is gone. */}
      <Button autoFocus onClick={failedOnServer ? retry : reset}>
        Try again
      </Button>
    </main>
  );
}
