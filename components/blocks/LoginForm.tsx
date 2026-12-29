"use client";

import { useState, useTransition } from "react";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { navigate, sendOtp } from "@/actions";

export const LoginForm = () => {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pending) return;
    setError("");
    startTransition(async () => {
      const res = await sendOtp(email);

      if (res.status === "error") {
        setError(res.message!);
        return;
      }

      await navigate("/verify-otp");
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-2">
        <label htmlFor="email" className="text-sm font-medium">
          Email
        </label>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          required
          autoFocus
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-describedby={error ? "email-error" : undefined}
        />
        {error && (
          <p id="email-error" role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
      {/* Not disabled while pending, which would drop the keyboard focus. */}
      <Button
        type="submit"
        className="w-full aria-disabled:opacity-50"
        aria-disabled={pending}
      >
        {pending ? "Sending code…" : "Send code"}
      </Button>
    </form>
  );
};
