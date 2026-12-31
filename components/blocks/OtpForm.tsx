"use client";

import { useRef, useState, useTransition } from "react";
import { Button } from "../ui/button";
import { CODE_LENGTH, CodeInput } from "../ui/code-input";
import { navigate, verifyOtp } from "@/actions";

type OtpFormProps = {
  email: string;
};

export const OtpForm = ({ email }: OtpFormProps) => {
  const [digits, setDigits] = useState<string[]>(Array(CODE_LENGTH).fill(""));
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const firstBox = useRef<HTMLInputElement>(null);

  const signIn = (code: string) => {
    if (pending) return;
    setError("");
    startTransition(async () => {
      const res = await verifyOtp(email, code);

      if (res.status === "error") {
        setError("That code didn’t work. Check it or request a new one.");
        firstBox.current?.focus();
        return;
      }

      await navigate("/channel");
    });
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        signIn(digits.join(""));
      }}
      className="space-y-4"
    >
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Code</legend>
        <CodeInput
          ref={firstBox}
          value={digits}
          onChange={setDigits}
          onFill={signIn}
          readOnly={pending}
          invalid={!!error}
          describedBy={error ? "otp-error" : undefined}
        />
        {error && (
          <p id="otp-error" role="alert" className="mt-2 text-sm text-destructive">
            {error}
          </p>
        )}
      </fieldset>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
};
