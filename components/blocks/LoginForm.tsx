"use client";

import { sendOtp } from "@/actions";
import { ActionForm } from "../ui/form";
import { Field, Input } from "../ui/input";

export const LoginForm = () => (
  <ActionForm
    action={sendOtp}
    submit="Send code"
    pendingLabel="Sending code…"
    button={{ className: "w-full" }}
  >
    {(invalid) => (
      <Field id="email" label="Email">
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          autoFocus
          {...invalid}
        />
      </Field>
    )}
  </ActionForm>
);
