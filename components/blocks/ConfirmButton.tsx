"use client";

import { useRef, useState } from "react";
import { firstVisible } from "@/lib/focus";
import type { Result } from "@/lib/types";
import { Button } from "../ui/button";
import { ConfirmDialog } from "../ui/form";

// Asks before it changes an entry of a list. On success the entry leaves the page,
// and this with it, so the focus moves to the element with the id `focusAfter`.
export const ConfirmButton = ({
  label,
  name,
  focusAfter,
  ...dialog
}: {
  label: string;
  name: string; // of the entry
  title: string;
  description: string;
  pendingLabel: string;
  action: () => Promise<Result>;
  focusAfter: string;
}) => {
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        ref={trigger}
        variant="outline"
        size="sm"
        aria-haspopup="dialog"
        aria-label={`${label}: ${name}`}
        onClick={() => setOpen(true)}
      >
        {label}
      </Button>
      <ConfirmDialog
        {...dialog}
        open={open}
        onOpenChange={setOpen}
        submit={label}
        finalFocus={() => firstVisible(trigger.current, focusAfter)}
      />
    </>
  );
};
