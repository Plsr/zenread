"use client";

import { ArrowPathIcon } from "@heroicons/react/16/solid";
import clsx from "clsx";
import { useTransition } from "react";
import { refreshFeeds } from "@/actions";
import { Button } from "../ui/button";

export const RefreshButton = () => {
  const [pending, startTransition] = useTransition();

  return (
    <Button
      variant="ghost"
      size="icon"
      className="size-9 aria-disabled:opacity-50"
      aria-label="Refresh feeds"
      title="Refresh feeds"
      // Not disabled: that would drop the keyboard focus.
      aria-disabled={pending}
      onClick={() => {
        if (!pending) startTransition(refreshFeeds);
      }}
    >
      <ArrowPathIcon
        className={clsx("size-4", pending && "motion-safe:animate-spin")}
      />
    </Button>
  );
};
