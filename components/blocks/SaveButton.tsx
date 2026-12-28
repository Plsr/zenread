"use client";

import { BookmarkIcon as SavedIcon } from "@heroicons/react/16/solid";
import { BookmarkIcon } from "@heroicons/react/24/outline";
import { unstable_rethrow } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { saveArticle } from "@/actions";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";

type Props = { itemId: number; saved: boolean };

export const SaveButton = ({ itemId, saved }: Props) => {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [asking, setAsking] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const Icon = saved ? SavedIcon : BookmarkIcon;

  const save = (confirmed = false) =>
    startTransition(async () => {
      try {
        const result = await saveArticle(itemId, !saved, confirmed);
        setError(result.error);
        if (result.confirm) setAsking(true);
      } catch (error) {
        unstable_rethrow(error); // the redirect
        setError("That did not work. Try again");
      }
    });

  const alert = error && (
    <p role="alert" className="text-sm text-destructive">
      {error}
    </p>
  );

  return (
    <div className="space-y-2">
      {/* Not disabled while saving, which would drop the keyboard focus. */}
      <Button
        id="save-article"
        ref={buttonRef}
        variant="outline"
        size="sm"
        className="gap-2 aria-disabled:opacity-50"
        aria-label={saved ? "Saved: remove from saved" : undefined}
        title={saved ? "Remove from saved" : undefined}
        aria-disabled={pending}
        onClick={() => {
          if (pending) return;
          setError("");
          save();
        }}
      >
        {/* The outline is drawn for 24px; at 16px its lines need more weight. */}
        <Icon className="size-4" strokeWidth={saved ? undefined : 2.25} />
        {saved ? "Saved" : "Save"}
      </Button>
      {!asking && alert}

      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent
          role="alertdialog"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            (buttonRef.current ?? document.getElementById("list"))?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>Remove from saved?</DialogTitle>
            <DialogDescription>
              You no longer follow this feed, so you will not be able to open
              this article again.
            </DialogDescription>
          </DialogHeader>
          {alert}
          <DialogFooter className="gap-2 sm:gap-0">
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <Button
              className="aria-disabled:opacity-50"
              aria-disabled={pending}
              onClick={() => !pending && save(true)}
            >
              {pending ? "Removing…" : "Remove"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
