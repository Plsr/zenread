"use client";

import type { Result } from "@/lib/types";
import { Button, type ButtonProps } from "../ui/button";
import { FormError, useAction } from "../ui/form";

// Takes an entry out of a list. The button disappears with it, so the focus moves
// to the element with the id `focusAfter`.
export const RemoveButton = ({
  action,
  focusAfter,
  ...props
}: ButtonProps & { action: () => Promise<Result>; focusAfter: string }) => {
  const { error, pending, run } = useAction();
  return (
    <>
      <FormError>{error}</FormError>
      <Button
        size="sm"
        pending={pending}
        onClick={() => run(action, () => document.getElementById(focusAfter)?.focus())}
        {...props}
      />
    </>
  );
};
