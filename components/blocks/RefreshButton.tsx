"use client";

import { ArrowPathIcon } from "@heroicons/react/16/solid";
import clsx from "clsx";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "../ui/button";

export const RefreshButton = () => {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <Button
      variant="ghost"
      size="icon"
      className="size-9"
      aria-label="Refresh feeds"
      title="Refresh feeds"
      disabled={pending}
      onClick={() => startTransition(() => router.refresh())}
    >
      <ArrowPathIcon
        className={clsx("size-4", pending && "motion-safe:animate-spin")}
      />
    </Button>
  );
};
