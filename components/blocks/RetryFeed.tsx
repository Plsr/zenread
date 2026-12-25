"use client";

import { useActionState } from "react";
import { retryFeed } from "@/actions";
import { Button } from "../ui/button";

export const RetryFeed = ({ channelId }: { channelId: number }) => {
  const [message, formAction, isPending] = useActionState(async () => {
    const message = await retryFeed(channelId).catch(
      () => "That did not work. Reload the page and try again."
    );
    // This is about to disappear, and the keyboard focus with it.
    if (!message) document.getElementById("feed-title")?.focus();
    return message;
  }, "");

  return (
    <form
      action={formAction}
      onSubmit={(event) => isPending && event.preventDefault()}
      className="flex flex-wrap items-center gap-x-3 gap-y-1"
    >
      {/* Not disabled while pending: that would drop the keyboard focus. */}
      <Button
        variant="outline"
        size="sm"
        aria-disabled={isPending}
        className="aria-disabled:opacity-50"
      >
        {isPending ? "Trying…" : "Try again"}
      </Button>
      <p role="status" className="text-muted-foreground">
        {!isPending && message}
      </p>
    </form>
  );
};
