"use client";

import { useRef } from "react";
import { mute } from "@/actions";
import { ActionForm } from "../ui/form";
import { Field, Input, Select } from "../ui/input";

export const MuteForm = ({ feeds }: { feeds: { id: number; name: string }[] }) => {
  const wordRef = useRef<HTMLInputElement>(null);

  return (
    <ActionForm
      action={mute}
      onSuccess={() => {
        if (!wordRef.current) return;
        wordRef.current.value = "";
        wordRef.current.focus();
      }}
      submit="Mute"
      pendingLabel="Muting…"
      button={{ className: "w-full" }}
    >
      {(invalid) => (
        <>
          <Field id="word" label="Word or phrase">
            <Input
              ref={wordRef}
              id="word"
              name="word"
              dir="auto"
              required
              maxLength={100}
              autoComplete="off"
              {...invalid}
              aria-describedby="word-hint"
            />
            <p id="word-hint" className="text-sm text-muted-foreground">
              Whole words only: “art” does not hide “party”. Upper and lower case are the same.
            </p>
          </Field>
          <Field id="feed" label="Where">
            <Select id="feed" name="feed">
              <option value="">All feeds</option>
              {feeds.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
          </Field>
        </>
      )}
    </ActionForm>
  );
};
