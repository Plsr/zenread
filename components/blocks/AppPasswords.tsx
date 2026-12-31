"use client";

import { useState } from "react";
import { createAppPassword, deleteAppPassword } from "@/actions";
import { ActionForm } from "../ui/form";
import { Field, Input } from "../ui/input";
import { RemoveButton } from "./RemoveButton";

type Props = { passwords: { id: number; name: string }[] };

export const AppPasswords = ({ passwords }: Props) => {
  const [created, setCreated] = useState<{ name: string; password: string } | null>(null);

  return (
    <div className="space-y-4">
      {passwords.length > 0 && (
        <ul className="divide-y rounded-md border">
          {passwords.map(({ id, name }) => (
            <li key={id} className="flex items-center gap-2 py-1 pr-1 pl-3">
              <bdi className="min-w-0 flex-1 text-sm wrap-anywhere">{name}</bdi>
              <RemoveButton
                variant="ghost"
                aria-label={`Revoke ${name}`}
                action={() => deleteAppPassword(id)}
                focusAfter="app-passwords"
              >
                Revoke
              </RemoveButton>
            </li>
          ))}
        </ul>
      )}
      <div role="status">
        {created && (
          <div className="space-y-2 rounded-md bg-muted p-3 text-sm">
            <p>
              Password for <bdi className="font-medium">{created.name}</bdi>. Enter it in the app
              now, it is not shown again:
            </p>
            <p className="font-mono select-all">{created.password}</p>
          </div>
        )}
      </div>
      <ActionForm
        action={createAppPassword}
        onSuccess={(created, form) => {
          setCreated(created);
          form.reset();
        }}
        submit="Create app password"
        button={{ variant: "outline", className: "w-full" }}
      >
        {(invalid) => (
          <Field id="appName" label="Name">
            <Input
              id="appName"
              name="name"
              required
              maxLength={100}
              placeholder="Capy Reader on my phone"
              autoComplete="off"
              {...invalid}
            />
          </Field>
        )}
      </ActionForm>
    </div>
  );
};
