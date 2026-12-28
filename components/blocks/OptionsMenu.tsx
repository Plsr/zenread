"use client";

import { EllipsisHorizontalIcon } from "@heroicons/react/16/solid";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import { unstable_rethrow } from "next/navigation";
import {
  type FormEvent,
  useActionState,
  useEffect,
  useState,
  useTransition,
} from "react";
import { closeFeeds, firstVisible } from "@/lib/focus";
import { Button } from "../ui/button";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  Dialog,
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
      <DialogFooter>
        <AlertDialogClose render={<Button type="button" variant="outline" />}>
          Cancel
        </AlertDialogClose>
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
  const buttonId = `menu-button-${id}`;
  const close = () => setOpen(null);
  const finalFocus = () => firstVisible(buttonId, "feeds", "feeds-button");

  return (
    <>
      <Menu>
        <MenuTrigger
          id={buttonId}
          aria-label={`Options for ${name}`}
          title="Options"
          render={
            <Button
              variant="ghost"
              size="icon"
              className="size-9 shrink-0 text-muted-foreground hover:bg-background/50 focus-visible:ring-inset focus-visible:ring-offset-0 data-open:bg-background/50"
            />
          }
        >
          <EllipsisHorizontalIcon className="size-4" />
        </MenuTrigger>
        <MenuContent
          align="end"
          sideOffset={2}
          className="min-w-40 rounded-md border bg-popover p-1 text-popover-foreground shadow-sheet outline-hidden transition-opacity duration-150 data-ending-style:opacity-0"
        >
          {options.map(({ label }) => (
            <MenuItem
              key={label}
              onSelect={() => {
                closeFeeds();
                setOpen(label);
              }}
              className="flex h-10 cursor-pointer items-center rounded-sm px-3 text-sm font-medium outline-hidden data-highlighted:bg-accent"
            >
              {label}
            </MenuItem>
          ))}
        </MenuContent>
      </Menu>

      {options.map(({ label, title, description, isAlert, form }) =>
        isAlert ? (
          <AlertDialog key={label} open={open === label} onOpenChange={close}>
            <AlertDialogContent finalFocus={finalFocus}>
              <DialogHeader>
                <AlertDialogTitle>{title}</AlertDialogTitle>
                <AlertDialogDescription>{description}</AlertDialogDescription>
              </DialogHeader>
              {form(close)}
            </AlertDialogContent>
          </AlertDialog>
        ) : (
          <Dialog key={label} open={open === label} onOpenChange={close}>
            <DialogContent finalFocus={finalFocus}>
              <DialogHeader>
                <DialogTitle>{title}</DialogTitle>
                <DialogDescription>{description}</DialogDescription>
              </DialogHeader>
              {form(close)}
            </DialogContent>
          </Dialog>
        )
      )}
    </>
  );
};
