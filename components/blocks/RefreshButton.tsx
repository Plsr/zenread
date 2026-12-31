"use client";

import { ArrowPathIcon } from "@heroicons/react/16/solid";
import { refreshFeeds } from "@/actions";
import { cn } from "@/lib/utils";
import { Button } from "../ui/button";
import { FormError, useAction } from "../ui/form";

export const RefreshButton = () => {
  const { error, pending, run } = useAction();

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="size-9"
        aria-label="Refresh feeds"
        title="Refresh feeds"
        pending={pending}
        onClick={() => run(refreshFeeds)}
      >
        <ArrowPathIcon className={cn("size-4", pending && "motion-safe:animate-spin")} />
      </Button>
      <FormError>{error}</FormError>
    </>
  );
};
