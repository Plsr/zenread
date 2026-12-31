"use client";

import { AlertDialogClose } from "@ui-sdk/react/alert-dialog";
import { unstable_rethrow } from "next/navigation";
import { type ComponentProps, type ReactNode, useId, useState, useTransition } from "react";
import type { Result } from "@/lib/types";
import { Button, type ButtonProps } from "./button";
import { Dialog } from "./dialog";

// Actions report their own errors. This adds the ones that never reach the server.
export const attempt = async <T,>(action: () => Promise<Result<T>>): Promise<Result<T>> => {
  try {
    return await action();
  } catch (error) {
    unstable_rethrow(error); // redirects
    return { ok: false, error: "That did not work. Try again" };
  }
};

export const useAction = () => {
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const run = <T,>(action: () => Promise<Result<T>>, onSuccess?: (data: T) => void) => {
    if (pending) return;
    setError("");
    startTransition(async () => {
      const result = await attempt(action);
      if (result.ok) onSuccess?.(result.data);
      else setError(result.error);
    });
  };
  return { error, pending, run };
};

export const FormError = ({ id, children }: { id?: string; children: string }) =>
  children && (
    <p id={id} role="alert" className="text-sm text-destructive">
      {children}
    </p>
  );

type Invalid = Pick<ComponentProps<"input">, "aria-invalid" | "aria-describedby">;

type FormProps<T> = {
  action: (formData: FormData) => Promise<Result<T>>;
  onSuccess?: (data: T, form: HTMLFormElement) => void;
  submit: string;
  pendingLabel?: string;
  button?: ButtonProps;
  buttons?: ReactNode; // before the submit button
  children?: ReactNode | ((invalid: Invalid) => ReactNode); // gets props for a refused field
};

// Not a form action: React would reset the fields after an error.
export const ActionForm = <T,>({
  action,
  onSuccess,
  submit,
  pendingLabel = submit,
  button,
  buttons,
  children,
}: FormProps<T>) => {
  const id = useId();
  const { error, pending, run } = useAction();

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        run(
          () => action(new FormData(form)),
          (data) => {
            if (form.isConnected) onSuccess?.(data, form); // else its dialog was closed
          }
        );
      }}
    >
      {typeof children === "function"
        ? children(error ? { "aria-invalid": true, "aria-describedby": id } : {})
        : children}
      <FormError id={id}>{error}</FormError>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {buttons}
        <Button pending={pending} {...button}>
          {pending ? pendingLabel : submit}
        </Button>
      </div>
    </form>
  );
};

type ConfirmProps<T> = Pick<FormProps<T>, "submit" | "pendingLabel" | "onSuccess"> &
  Pick<ComponentProps<typeof Dialog>, "open" | "onOpenChange" | "title" | "description" | "finalFocus"> & {
    action: () => Promise<Result<T>>;
  };

export const ConfirmDialog = <T,>({ action, submit, pendingLabel, onSuccess, ...dialog }: ConfirmProps<T>) => (
  <Dialog isAlert {...dialog}>
    <ActionForm
      action={action}
      onSuccess={onSuccess}
      submit={submit}
      pendingLabel={pendingLabel}
      buttons={
        <AlertDialogClose render={<Button type="button" variant="outline" />}>Cancel</AlertDialogClose>
      }
    />
  </Dialog>
);
