"use client";

import { unstable_rethrow } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { MAX_LENGTH } from "@/lib/util/highlightInput";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { FormError } from "./OptionsMenu";

type Props = {
  title: string;
  quote: string; // empty for a note on the whole article
  note: string;
  required?: boolean; // whether there must be a note
  // Returns an error message, if any. Closing is up to the caller.
  onSave: (note: string) => Promise<string>;
  onClose: () => void;
  finalFocus?: () => HTMLElement | null;
};

export const NoteDialog = ({
  title,
  quote,
  note,
  required,
  onSave,
  onClose,
  finalFocus,
}: Props) => {
  const [text, setText] = useState(note);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const textRef = useRef<HTMLTextAreaElement>(null);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        // At the top of phones, so that the keyboard does not cover the buttons.
        className="max-sm:mt-3 max-sm:mb-auto"
        // Focus would select an existing note, and typing replace it.
        initialFocus={note ? "content" : () => textRef.current}
        finalFocus={finalFocus}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {quote && (
          <blockquote
            dir="auto"
            className="max-h-24 overflow-y-auto font-serif whitespace-pre-line wrap-anywhere"
          >
            {quote}
          </blockquote>
        )}
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (pending) return;
            startTransition(async () => {
              const message = await onSave(text.trim()).catch((error) => {
                unstable_rethrow(error); // the redirect to sign in
                return "That did not work. Try again";
              });
              setError(message);
            });
          }}
        >
          <textarea
            ref={textRef}
            aria-label="Note"
            dir="auto"
            rows={4}
            required={required}
            maxLength={MAX_LENGTH}
            value={text}
            onChange={(event) => setText(event.target.value)}
            className="w-full resize-y rounded-md border border-input bg-background px-3 py-2 font-serif text-base ring-offset-background focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          />
          <FormError>{error}</FormError>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>
              Cancel
            </DialogClose>
            <Button className="aria-disabled:opacity-50" aria-disabled={pending}>
              {pending ? "Saving…" : "Save note"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
