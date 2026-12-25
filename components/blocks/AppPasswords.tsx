"use client";

import { useActionState } from "react";
import { createAppPassword, deleteAppPassword } from "@/actions";
import { Button } from "../ui/button";
import { Input } from "../ui/input";

type Props = { passwords: { id: number; name: string }[] };

export const AppPasswords = ({ passwords }: Props) => {
  const [state, create, isCreating] = useActionState(createAppPassword, {
    error: "",
    name: "",
    password: "",
  });
  const [removeError, remove, isRemoving] = useActionState(
    async (_state: string, formData: FormData) => {
      const error = await deleteAppPassword(Number(formData.get("id")));
      // The button is about to disappear, and the keyboard focus with it.
      if (!error) document.getElementById("app-passwords")?.focus();
      return error;
    },
    ""
  );

  return (
    <div className="space-y-4">
      {passwords.length > 0 && (
        <ul className="divide-y rounded-md border">
          {passwords.map(({ id, name }) => (
            <li key={id} className="flex items-center gap-2 py-1 pr-1 pl-3">
              <bdi className="min-w-0 flex-1 text-sm wrap-anywhere">{name}</bdi>
              <form
                action={remove}
                onSubmit={(event) => isRemoving && event.preventDefault()}
              >
                <input type="hidden" name="id" value={id} />
                <Button variant="ghost" size="sm" aria-label={`Revoke ${name}`}>
                  Revoke
                </Button>
              </form>
            </li>
          ))}
        </ul>
      )}
      {removeError && (
        <p role="alert" className="text-sm text-destructive">
          {removeError}
        </p>
      )}
      <div role="status">
        {state.password && (
          <div className="space-y-2 rounded-md bg-muted p-3 text-sm">
            <p>
              Password for <bdi className="font-medium">{state.name}</bdi>. Enter
              it in the app now, it is not shown again:
            </p>
            <p className="font-mono select-all">{state.password}</p>
          </div>
        )}
      </div>
      <form
        action={create}
        onSubmit={(event) => isCreating && event.preventDefault()}
        className="grid gap-2"
      >
        <label htmlFor="appName" className="text-sm font-medium">
          Name
        </label>
        <Input
          id="appName"
          name="name"
          required
          maxLength={100}
          placeholder="Capy Reader on my phone"
          autoComplete="off"
          defaultValue={state.error ? state.name : ""}
          aria-invalid={!!state.error}
          aria-describedby={state.error ? "appName-error" : undefined}
        />
        {state.error && (
          <p id="appName-error" role="alert" className="text-sm text-destructive">
            {state.error}
          </p>
        )}
        <Button
          variant="outline"
          aria-disabled={isCreating}
          className="w-full aria-disabled:opacity-50"
        >
          Create app password
        </Button>
      </form>
    </div>
  );
};
