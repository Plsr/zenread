"use client";

import { EllipsisHorizontalIcon } from "@heroicons/react/16/solid";
import { unstable_rethrow } from "next/navigation";
import {
  type FormEvent,
  useActionState,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { closeFeeds, focusFirst } from "@/lib/focus";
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

// Not disabled while pending, which would drop the keyboard focus.
export const SubmitButton = ({
  isPending,
  children,
}: {
  isPending: boolean;
  children: React.ReactNode;
}) => (
  <Button
    className="aria-disabled:opacity-50"
    aria-disabled={isPending}
    onClick={(event) => isPending && event.preventDefault()}
  >
    {children}
  </Button>
);

export const FormError = ({ id, children }: { id?: string; children: string }) =>
  children && (
    <p id={id} role="alert" className="text-sm text-destructive">
      {children}
    </p>
  );

// For forms whose action returns an error message. Not a form action: React
// would reset the fields after an error.
export const useSubmit = (
  action: (formData: FormData) => Promise<string>,
  onSuccess: () => void
) => {
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPending) return;
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const message = await action(formData).catch((error) => {
        unstable_rethrow(error); // the redirect to sign in
        return "That did not work. Try again";
      });
      setError(message);
      if (!message) onSuccess();
    });
  };
  return { error, isPending, onSubmit };
};

type RenameState = { status: string; message: string; name: string };

export const RenameForm = ({
  action,
  name,
  onSuccess,
}: {
  action: (state: unknown, formData: FormData) => Promise<RenameState>;
  name: string;
  onSuccess: () => void;
}) => {
  const [state, formAction, isPending] = useActionState(action, {
    status: "",
    message: "",
    name,
  });
  useEffect(() => {
    if (state.status === "success") onSuccess();
  }, [state, onSuccess]);
  const failed = state.status === "error";

  return (
    <form action={formAction} className="grid gap-4">
      <div className="grid gap-2">
        <label htmlFor="newName" className="text-sm font-medium">
          Name
        </label>
        {/* React resets the form after an action; defaultValue keeps the name. */}
        <Input
          id="newName"
          name="name"
          dir="auto"
          required
          maxLength={200}
          autoComplete="off"
          defaultValue={state.name}
          aria-invalid={failed}
          aria-describedby={failed ? "newName-error" : undefined}
        />
        <FormError id="newName-error">{failed ? state.message : ""}</FormError>
      </div>
      <DialogFooter>
        <SubmitButton isPending={isPending}>
          {isPending ? "Saving…" : "Save"}
        </SubmitButton>
      </DialogFooter>
    </form>
  );
};

// The action returns an error message. On success the feed or folder leaves
// the list, which unmounts this with its dialog.
export const ConfirmForm = ({
  action,
  label,
  pendingLabel,
}: {
  action: () => Promise<string>;
  label: string;
  pendingLabel: string;
}) => {
  const [error, formAction, isPending] = useActionState(action, "");

  return (
    <form action={formAction} className="grid gap-4">
      <FormError>{error}</FormError>
      <DialogFooter className="gap-2 sm:gap-0">
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <SubmitButton isPending={isPending}>
          {isPending ? pendingLabel : label}
        </SubmitButton>
      </DialogFooter>
    </form>
  );
};

type Option = {
  label: string;
  title: React.ReactNode;
  description: string;
  isAlert?: boolean;
  form: (close: () => void) => React.ReactNode;
};

// The "…" button of a feed or folder; each option opens a dialog.
export const OptionsMenu = ({
  id,
  name,
  options,
}: {
  id: string; // unique on the page
  name: string;
  options: Option[];
}) => {
  const [open, setOpen] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = `menu-${id}`;
  const buttonId = `menu-button-${id}`;
  const anchor = `--menu-${id}`;
  const close = () => setOpen(null);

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
        {options.map(({ label }) => (
          <Button
            key={label}
            variant="ghost"
            className="w-full justify-start px-3"
            onClick={() => {
              menuRef.current?.hidePopover();
              closeFeeds();
              setOpen(label);
            }}
          >
            {label}
          </Button>
        ))}
      </div>

      {options.map(({ label, title, description, isAlert, form }) => (
        <Dialog key={label} open={open === label} onOpenChange={close}>
          <DialogContent
            role={isAlert ? "alertdialog" : "dialog"}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              focusFirst(buttonId, "feeds", "feeds-button");
            }}
          >
            <DialogHeader>
              <DialogTitle className="wrap-anywhere">{title}</DialogTitle>
              <DialogDescription>{description}</DialogDescription>
            </DialogHeader>
            {form(close)}
          </DialogContent>
        </Dialog>
      ))}
    </>
  );
};
