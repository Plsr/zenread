"use client";

import { ArrowPathIcon } from "@heroicons/react/16/solid";
import clsx from "clsx";
import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";
import { refreshFeeds } from "@/actions";
import { Button } from "../ui/button";

export const RefreshButton = () => {
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  const refresh = () =>
    startTransition(async () => {
      const ok = await refreshFeeds().then(
        () => true,
        (error) => {
          unstable_rethrow(error); // the redirect to sign in
          return false;
        }
      );
      startTransition(() => setFailed(!ok));
    });

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="size-9 aria-disabled:opacity-50"
        aria-label="Refresh feeds"
        title="Refresh feeds"
        // Not disabled: that would drop the keyboard focus.
        aria-disabled={pending}
        onClick={() => {
          if (!pending) refresh();
        }}
      >
        <ArrowPathIcon
          className={clsx("size-4", pending && "motion-safe:animate-spin")}
        />
      </Button>
      {failed && !pending && (
        <p role="alert" className="basis-full px-1 text-xs text-destructive lg:px-3">
          Could not refresh. Try again
        </p>
      )}
    </>
  );
};
