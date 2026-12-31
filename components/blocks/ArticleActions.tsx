"use client";

import { BookmarkIcon as SavedIcon } from "@heroicons/react/16/solid";
import { BookmarkIcon, EnvelopeIcon } from "@heroicons/react/24/outline";
import { type Ref, startTransition, useEffect, useRef, useState } from "react";
import { markRead, markUnread, saveArticle } from "@/actions";
import { firstVisible } from "@/lib/focus";
import { keptLists, report } from "@/lib/keptLists";
import { cn } from "@/lib/utils";
import { Button, type ButtonProps } from "../ui/button";
import { attempt, ConfirmDialog, useAction } from "../ui/form";

// The buttons of the open article. With `bar` they are in the bar below it: the
// icon only, large enough to tap.
type ActionProps = { itemId: number; bar?: boolean };

const ActionButton = ({
  action,
  label,
  bar,
  error,
  children, // the icon
  ...props
}: ButtonProps & {
  action: "save" | "mark-unread"; // Shortcuts finds the button by it
  label: string;
  bar: boolean;
  error: string;
  ref?: Ref<HTMLButtonElement>;
}) => (
  <>
    <Button
      type="button"
      variant="ghost"
      size={bar ? "icon" : "sm"}
      data-action={action}
      aria-label={label}
      title={bar ? label : undefined}
      className={bar ? "size-11" : "h-8 gap-1.5 px-2 text-xs"}
      {...props}
    >
      {children}
      {!bar && label}
    </Button>
    {error && (
      <p
        role="alert"
        className={cn(
          "text-sm text-destructive",
          bar
            ? "absolute inset-x-0 bottom-full border-t bg-background px-4 py-2"
            : "order-last basis-full px-2 py-1"
        )}
      >
        {error}
      </p>
    )}
  </>
);

// The outline is drawn for 24px; smaller, its lines need more weight.
const outline = (bar: boolean) =>
  bar ? { className: "size-5", strokeWidth: 1.75 } : { className: "size-4", strokeWidth: 2 };

export const SaveButton = ({ itemId, saved, bar = false }: ActionProps & { saved: boolean }) => {
  const { error, pending, run } = useAction();
  const [asking, setAsking] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const pressed = useRef(false);

  // Removing takes the row out of the list of saved articles, and this button with
  // it. The one below the article appears instead.
  useEffect(
    () => () => {
      if (!pressed.current || document.activeElement !== document.body) return;
      firstVisible(...document.querySelectorAll<HTMLElement>("[data-action=save]"))?.focus();
    },
    []
  );

  const save = async (confirmed: boolean) => {
    keptLists.forgetSaved();
    const result = await saveArticle(itemId, { saved: !saved, confirmed });
    if (result.ok && result.data === "done") report(itemId, { saved: !saved });
    return result;
  };

  return (
    <>
      <ActionButton
        ref={buttonRef}
        action="save"
        label={saved ? "Saved" : "Save"}
        bar={bar}
        pending={pending}
        error={error}
        aria-label={saved ? "Saved: remove from saved" : "Save"}
        title={saved ? "Remove from saved" : bar ? "Save" : undefined}
        onClick={() => {
          pressed.current = true;
          run(
            () => save(false),
            (outcome) => setAsking(outcome === "confirm")
          );
        }}
      >
        {saved ? (
          <SavedIcon className={cn("text-mark", bar ? "size-5" : "size-4")} />
        ) : (
          <BookmarkIcon {...outline(bar)} />
        )}
      </ActionButton>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="Remove from saved?"
        description="You no longer follow this feed, so you will not be able to open this article again."
        submit="Remove"
        pendingLabel="Removing…"
        action={() => save(true)}
        finalFocus={() => buttonRef.current ?? document.getElementById("list")}
      />
    </>
  );
};

export const UnreadButton = ({ itemId, listId, bar = false }: ActionProps & { listId: string }) => {
  const { error, pending, run } = useAction();
  const leaving = useRef(false);

  // It closes the article, so focus moves to its place in the list.
  useEffect(
    () => () => {
      if (leaving.current) document.getElementById(`item-${itemId}`)?.focus();
    },
    [itemId]
  );

  return (
    <ActionButton
      action="mark-unread"
      label="Mark as unread"
      bar={bar}
      pending={pending}
      error={error}
      onClick={() => {
        leaving.current = true;
        report(itemId, { read: false });
        run(async () => {
          const result = await attempt(() => markUnread(listId, itemId));
          if (!result.ok) {
            leaving.current = false;
            report(itemId, { read: true });
          }
          return result;
        });
      }}
    >
      <EnvelopeIcon {...outline(bar)} />
    </ActionButton>
  );
};

// Shows the change in the lists at once, and takes it back if it fails.
export const setRead = (itemId: number, read: boolean) => {
  report(itemId, { read });
  startTransition(async () => {
    const result = await attempt<unknown>(() =>
      read ? markRead(itemId) : markUnread(null, itemId)
    );
    if (!result.ok) report(itemId, { read: !read });
  });
};

// Marks the article read when it is opened.
export const MarkRead = ({ itemId, read }: { itemId: number; read: boolean }) => {
  const opened = useRef(false);

  useEffect(() => {
    // Only on opening: not again while "Mark as unread" is under way.
    if (!opened.current && !read) setRead(itemId, true);
    opened.current = true;
  }, [itemId, read]);

  return null;
};
