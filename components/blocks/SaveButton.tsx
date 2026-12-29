"use client";

import { BookmarkIcon as SavedIcon } from "@heroicons/react/16/solid";
import { BookmarkIcon } from "@heroicons/react/24/outline";
import { unstable_rethrow } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { saveArticle } from "@/actions";
import { keptLists } from "@/lib/keptLists";
import { Button } from "../ui/button";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  DialogFooter,
  DialogHeader,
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
      keptLists.forgetSaved();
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
        <Icon className={saved ? "size-4 text-mark" : "size-4"} strokeWidth={saved ? undefined : 2.25} />
        {saved ? "Saved" : "Save"}
      </Button>
      {!asking && alert}

      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent
          finalFocus={() => buttonRef.current ?? document.getElementById("list")}
        >
          <DialogHeader>
            <AlertDialogTitle>Remove from saved?</AlertDialogTitle>
            <AlertDialogDescription>
              You no longer follow this feed, so you will not be able to open
              this article again.
            </AlertDialogDescription>
          </DialogHeader>
          {alert}
          <DialogFooter>
            <AlertDialogClose render={<Button type="button" variant="outline" />}>
              Cancel
            </AlertDialogClose>
            <Button
              className="aria-disabled:opacity-50"
              aria-disabled={pending}
              onClick={() => !pending && save(true)}
            >
              {pending ? "Removing…" : "Remove"}
            </Button>
          </DialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
