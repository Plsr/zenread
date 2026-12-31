"use client";

import { useRef, useState } from "react";
import { verifyOtp } from "@/actions";
import { Button } from "../ui/button";
import { CODE_LENGTH, CodeInput } from "../ui/code-input";
import { FormError, useAction } from "../ui/form";

export const OtpForm = ({ email }: { email: string }) => {
  const [digits, setDigits] = useState<string[]>(Array(CODE_LENGTH).fill(""));
  const { error, pending, run } = useAction();
  const firstBox = useRef<HTMLInputElement>(null);

  const signIn = (code: string) =>
    run(async () => {
      const result = await verifyOtp(email, code);
      if (!result.ok) firstBox.current?.focus();
      return result;
    });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        signIn(digits.join(""));
      }}
      className="space-y-4"
    >
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium">Code</legend>
        <CodeInput
          ref={firstBox}
          value={digits}
          onChange={setDigits}
          onFill={signIn}
          readOnly={pending}
          invalid={Boolean(error)}
          describedBy="otp-error"
        />
        <FormError id="otp-error">{error}</FormError>
      </fieldset>
      <Button className="w-full" pending={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
};
