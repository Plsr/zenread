"use client";

import { DialogClose } from "@ui-sdk/react/dialog";
import { useRef } from "react";
import { MAX_LENGTH } from "@/lib/highlightInput";
import type { Result } from "@/lib/types";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { ActionForm } from "../ui/form";
import { Textarea } from "../ui/input";

export const Note = ({ children }: { children: string }) => (
  <p
    dir="auto"
    className="border-s-2 border-input ps-3 font-serif whitespace-pre-line wrap-anywhere"
  >
    {children}
  </p>
);

export const NoteButtons = ({
  hasNote,
  onEdit,
  onRemove,
}: {
  hasNote: boolean;
  onEdit: () => void;
  onRemove: () => void;
}) => (
  <div className="-ml-3 flex">
    <Button type="button" variant="ghost" size="sm" onClick={onEdit}>
      {hasNote ? "Edit note" : "Add note"}
    </Button>
    <Button type="button" variant="ghost" size="sm" onClick={onRemove}>
      Remove
    </Button>
  </div>
);

export type Editing = {
  quote: string; // empty for a note on the whole article
  note: string;
  save: (note: string) => Promise<Result>;
};

export const NoteDialog = ({
  editing: { quote, note, save },
  onClose,
  finalFocus,
}: {
  editing: Editing;
  onClose: () => void;
  finalFocus?: () => HTMLElement | null;
}) => {
  const textRef = useRef<HTMLTextAreaElement>(null);

  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={note ? "Edit note" : quote ? "Add a note" : "Note on this article"}
      // At the top of phones, so that the keyboard does not cover the buttons.
      className="max-sm:mt-3 max-sm:mb-auto"
      // Focus would select an existing note, and typing replace it.
      initialFocus={note ? "content" : () => textRef.current}
      finalFocus={finalFocus}
    >
      {quote && (
        <blockquote
          dir="auto"
          className="max-h-24 overflow-y-auto font-serif whitespace-pre-line wrap-anywhere"
        >
          {quote}
        </blockquote>
      )}
      <ActionForm
        action={() => save(textRef.current?.value.trim() ?? "")}
        onSuccess={onClose}
        submit="Save note"
        pendingLabel="Saving…"
        buttons={
          <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
        }
      >
        <Textarea
          ref={textRef}
          name="note"
          aria-label="Note"
          dir="auto"
          rows={4}
          required={!quote}
          maxLength={MAX_LENGTH}
          defaultValue={note}
        />
      </ActionForm>
    </Dialog>
  );
};
