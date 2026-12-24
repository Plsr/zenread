"use client";

import { useActionState, useEffect } from "react";
import { Button } from "../ui/button";
import { DialogFooter } from "../ui/dialog";
import { Input } from "../ui/input";
import { addChannel } from "@/actions";

type State = {
  status: string;
  message: string;
  feedUrl: string;
  channelId?: number;
};

export const AddChannelForm = ({
  onSuccess,
}: {
  onSuccess: (channelId: number) => void;
}) => {
  const [state, formAction, isPending] = useActionState<State, FormData>(
    addChannel,
    { status: "", message: "", feedUrl: "" }
  );
  // An effect, so a request from a dismissed dialog can't close a reopened one.
  useEffect(() => {
    if (state.channelId !== undefined) onSuccess(state.channelId);
  }, [state, onSuccess]);
  const failed = state.status === "error";

  return (
    <form action={formAction} className="grid gap-4">
      <div className="grid gap-2">
        <label htmlFor="feedUrl" className="text-sm font-medium">
          Feed URL
        </label>
        {/* React resets the form after an action; defaultValue keeps the URL. */}
        <Input
          id="feedUrl"
          name="feedUrl"
          type="url"
          required
          placeholder="https://example.com/feed.xml"
          defaultValue={state.feedUrl}
          aria-invalid={failed}
          aria-describedby={failed ? "feedUrl-error" : undefined}
        />
        {failed && (
          <p id="feedUrl-error" role="alert" className="text-sm text-destructive">
            {state.message}
          </p>
        )}
      </div>
      <DialogFooter>
        <Button disabled={isPending}>
          {isPending ? "Adding…" : "Add feed"}
        </Button>
      </DialogFooter>
    </form>
  );
};
