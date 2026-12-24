"use client";

import { useRef } from "react";
import { mute } from "@/actions";
import { Input } from "../ui/input";
import { FormError, SubmitButton, useSubmit } from "./OptionsMenu";

export const MuteForm = ({ feeds }: { feeds: { id: number; name: string }[] }) => {
  const wordRef = useRef<HTMLInputElement>(null);
  const { error, isPending, onSubmit } = useSubmit(mute, () => {
    if (!wordRef.current) return;
    wordRef.current.value = "";
    wordRef.current.focus();
  });

  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      <div className="grid gap-2">
        <label htmlFor="word" className="text-sm font-medium">
          Word or phrase
        </label>
        <Input
          ref={wordRef}
          id="word"
          name="word"
          dir="auto"
          required
          maxLength={100}
          autoComplete="off"
          aria-invalid={!!error}
          aria-describedby="word-hint"
        />
        <p id="word-hint" className="text-sm text-muted-foreground">
          Whole words only: “art” does not hide “party”. Upper and lower case
          are the same.
        </p>
      </div>
      <div className="grid gap-2">
        <label htmlFor="feed" className="text-sm font-medium">
          Where
        </label>
        <select
          id="feed"
          name="feed"
          className="h-10 w-full rounded-md border border-input bg-background px-3 text-base ring-offset-background focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 md:text-sm"
        >
          <option value="">All feeds</option>
          {feeds.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <FormError>{error}</FormError>
      <SubmitButton isPending={isPending}>
        {isPending ? "Muting…" : "Mute"}
      </SubmitButton>
    </form>
  );
};
