"use client";

import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";
import { unmute } from "@/actions";
import { focusFirst } from "@/lib/focus";
import { Button } from "../ui/button";
import { FormError } from "./OptionsMenu";

export const UnmuteButton = ({ id, word }: { id: number; word: string }) => {
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  return (
    <>
      <FormError>{error}</FormError>
      <Button
        variant="outline"
        size="sm"
        className="aria-disabled:opacity-50"
        aria-disabled={isPending}
        aria-label={`Remove ${word}`}
        onClick={() => {
          if (isPending) return;
          startTransition(async () => {
            const message = await unmute(id).catch((error) => {
              unstable_rethrow(error); // the redirect to sign in
              return "That did not work. Try again";
            });
            setError(message);
            if (!message) focusFirst("muted");
          });
        }}
      >
        Remove
      </Button>
    </>
  );
};
