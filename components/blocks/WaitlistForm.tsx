"use client";

import { useState } from "react";
import { joinWaitlist } from "@/actions";
import { ActionForm } from "../ui/form";
import { Field, Input } from "../ui/input";

export const WaitlistForm = () => {
  const [address, setAddress] = useState("");

  if (address) {
    return (
      // Takes the focus from the button that is gone, which also reads it out.
      <p ref={(element) => element?.focus()} tabIndex={-1} className="outline-hidden">
        You&rsquo;re on the list. We&rsquo;ll email{" "}
        <bdi className="font-medium wrap-anywhere">{address}</bdi> when your account is ready.
      </p>
    );
  }

  return (
    <ActionForm
      action={joinWaitlist}
      onSuccess={setAddress}
      submit="Join the waitlist"
      pendingLabel="Joining…"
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
};
