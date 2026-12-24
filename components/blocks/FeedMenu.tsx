"use client";

import { EllipsisHorizontalIcon } from "@heroicons/react/16/solid";
import { useActionState, useEffect, useRef, useState } from "react";
import { removeChannel, renameChannel } from "@/actions";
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
import { Input } from "../ui/input";

type Props = { id: number; name: string; isOpen: boolean };

const RenameForm = ({
  id,
  name,
  onSuccess,
}: Omit<Props, "isOpen"> & { onSuccess: () => void }) => {
  const [state, formAction, isPending] = useActionState(
    renameChannel.bind(null, id),
    { status: "", message: "", name }
  );
  useEffect(() => {
    if (state.status === "success") onSuccess();
  }, [state, onSuccess]);
  const failed = state.status === "error";

  return (
    <form action={formAction} className="grid gap-4">
      <div className="grid gap-2">
        <label htmlFor="feedName" className="text-sm font-medium">
          Name
        </label>
        {/* React resets the form after an action; defaultValue keeps the name. */}
        <Input
          id="feedName"
          name="name"
          dir="auto"
          required
          maxLength={200}
          autoComplete="off"
          defaultValue={state.name}
          aria-invalid={failed}
          aria-describedby={failed ? "feedName-error" : undefined}
        />
        {failed && (
          <p id="feedName-error" role="alert" className="text-sm text-destructive">
            {state.message}
          </p>
        )}
      </div>
      <DialogFooter>
        {/* Not disabled while saving, which would drop the keyboard focus. */}
        <Button
          className="aria-disabled:opacity-50"
          aria-disabled={isPending}
          onClick={(event) => isPending && event.preventDefault()}
        >
          {isPending ? "Saving…" : "Save"}
        </Button>
      </DialogFooter>
    </form>
  );
};

// On success the feed leaves the list, which unmounts this with its dialog.
const RemoveForm = ({ id, isOpen }: Omit<Props, "name">) => {
  const [error, formAction, isPending] = useActionState(
    () => removeChannel(id, isOpen),
    ""
  );

  return (
    <form action={formAction} className="grid gap-4">
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <DialogFooter className="gap-2 sm:gap-0">
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button
          className="aria-disabled:opacity-50"
          aria-disabled={isPending}
          onClick={(event) => isPending && event.preventDefault()}
        >
          {isPending ? "Removing…" : "Remove feed"}
        </Button>
      </DialogFooter>
    </form>
  );
};

export const FeedMenu = ({ id, name, isOpen }: Props) => {
  const [dialog, setDialog] = useState<"rename" | "remove" | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = `feed-menu-${id}`;
  const buttonId = `feed-menu-button-${id}`;
  const anchor = `--feed-menu-${id}`;

  const openDialog = (next: "rename" | "remove") => {
    menuRef.current?.hidePopover();
    setDialog(next);
  };
  const close = () => setDialog(null);
  // The button is gone once the feed is removed; the list is the next best place.
  const restoreFocus = (event: Event) => {
    event.preventDefault();
    (
      document.getElementById(buttonId) ?? document.getElementById("feeds")
    )?.focus();
  };

  return (
    <>
      <Button
        id={buttonId}
        variant="ghost"
        size="icon"
        className="size-9 shrink-0 text-muted-foreground focus-visible:ring-inset focus-visible:ring-offset-0"
        aria-label={`Options for ${name}`}
        title="Options"
        popoverTarget={menuId}
        style={{ anchorName: anchor }}
      >
        <EllipsisHorizontalIcon className="size-4" />
      </Button>
      {/* A native popover: closes on Escape and outside clicks, and is not
          clipped by the scrolling list. Centered without anchor support. */}
      <div
        ref={menuRef}
        id={menuId}
        popover="auto"
        role="group"
        aria-label={`Options for ${name}`}
        className="min-w-36 rounded-md border bg-popover p-1 text-popover-foreground shadow-md supports-[position-area:bottom]:m-0 [position-area:bottom_span-left] [position-try-fallbacks:flip-block,flip-inline,flip-block_flip-inline]"
        style={{ positionAnchor: anchor }}
      >
        <Button
          variant="ghost"
          className="w-full justify-start px-3"
          onClick={() => openDialog("rename")}
        >
          Rename
        </Button>
        <Button
          variant="ghost"
          className="w-full justify-start px-3"
          onClick={() => openDialog("remove")}
        >
          Remove
        </Button>
      </div>

      <Dialog open={dialog === "rename"} onOpenChange={close}>
        <DialogContent onCloseAutoFocus={restoreFocus}>
          <DialogHeader>
            <DialogTitle>Rename feed</DialogTitle>
            <DialogDescription>Only you see this name.</DialogDescription>
          </DialogHeader>
          <RenameForm id={id} name={name} onSuccess={close} />
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === "remove"} onOpenChange={close}>
        <DialogContent role="alertdialog" onCloseAutoFocus={restoreFocus}>
          <DialogHeader>
            <DialogTitle className="wrap-anywhere">
              Remove “<bdi>{name}</bdi>”?
            </DialogTitle>
            <DialogDescription>
              It disappears from your list. Articles you saved stay saved. You can
              add the feed again at any time.
            </DialogDescription>
          </DialogHeader>
          <RemoveForm id={id} isOpen={isOpen} />
        </DialogContent>
      </Dialog>
    </>
  );
};
