"use client";

import { useState, useTransition } from "react";
import { Input } from "../ui/input";
import { Button } from "../ui/button";
import { navigate, verifyOtp } from "@/actions";

type OtpFormProps = {
  email: string;
};

export const OtpForm = ({ email }: OtpFormProps) => {
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    startTransition(async () => {
      const res = await verifyOtp(email, otp.trim());

      if (res.status === "error") {
        setError("That code didn’t work. Check it or request a new one.");
        return;
      }

      await navigate("/channel");
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-2">
        <label htmlFor="otp" className="text-sm font-medium">
          Code
        </label>
        <Input
          id="otp"
          inputMode="numeric"
          autoComplete="one-time-code"
          required
          autoFocus
          value={otp}
          onChange={(e) => setOtp(e.target.value)}
          aria-invalid={!!error}
          aria-describedby={error ? "otp-error" : undefined}
        />
        {error && (
          <p id="otp-error" role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
};
