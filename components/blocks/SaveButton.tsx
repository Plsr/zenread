"use client";

import { BookmarkIcon as SavedIcon } from "@heroicons/react/16/solid";
import { BookmarkIcon } from "@heroicons/react/24/outline";
import { unstable_rethrow } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { saveArticle } from "@/actions";
import { report } from "@/lib/itemChange";
import { keptLists } from "@/lib/keptLists";
import { cn } from "@/lib/utils";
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
import { ActionButton } from "./ActionButton";

type Props = { itemId: number; saved: boolean; bar?: boolean };

export const SaveButton = ({ itemId, saved, bar }: Props) => {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [asking, setAsking] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const pressed = useRef(false);
  const Icon = saved ? SavedIcon : BookmarkIcon;

  // Removing takes the row out of the list of saved articles, and this button with
  // it. The one below the article appears instead.
  useEffect(
    () => () => {
      if (!pressed.current || document.activeElement !== document.body) return;
      [...document.querySelectorAll<HTMLElement>("[data-action=save]")]
        .find((button) => button.getClientRects().length)
        ?.focus();
    },
    []
  );

  const save = (confirmed = false) =>
    startTransition(async () => {
      keptLists.forgetSaved();
      try {
        const result = await saveArticle(itemId, !saved, confirmed);
        setError(result.error);
        if (result.confirm) setAsking(true);
        else if (!result.error) report(itemId, { saved: !saved });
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
    <>
      <ActionButton
        ref={buttonRef}
        action="save"
        label={saved ? "Saved" : "Save"}
        bar={bar}
        pending={pending}
        error={asking ? "" : error}
        aria-label={saved ? "Saved: remove from saved" : "Save"}
        title={saved ? "Remove from saved" : bar ? "Save" : undefined}
        onClick={() => {
          pressed.current = true;
          setError("");
          save();
        }}
      >
        {/* The outline is drawn for 24px; smaller, its lines need more weight. */}
        <Icon
          className={cn(bar ? "size-5" : "size-4", saved && "text-mark")}
          strokeWidth={saved ? undefined : bar ? 1.75 : 2}
        />
      </ActionButton>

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
    </>
  );
};
