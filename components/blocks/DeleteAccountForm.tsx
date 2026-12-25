"use client";

import { useActionState } from "react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { deleteAccount } from "@/actions";

export const DeleteAccountForm = () => {
  const [error, formAction, isPending] = useActionState(deleteAccount, "");

  return (
    <form action={formAction} className="grid gap-4">
      <div className="grid gap-2">
        <label htmlFor="confirmEmail" className="text-sm font-medium">
          Type your email address to confirm
        </label>
        <Input
          id="confirmEmail"
          name="email"
          type="email"
          required
          autoComplete="off"
          aria-invalid={!!error}
          aria-describedby={error ? "confirmEmail-error" : "delete-description"}
        />
        {error && (
          <p id="confirmEmail-error" role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
      {/* Not disabled while pending, which would drop the keyboard focus. */}
      <Button
        className="aria-disabled:opacity-50"
        aria-disabled={isPending}
        onClick={(event) => isPending && event.preventDefault()}
      >
        {isPending ? "Deleting…" : "Delete account"}
      </Button>
    </form>
  );
};
