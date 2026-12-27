"use client";

import { useActionState, useEffect, useState } from "react";
import { Button } from "../ui/button";
import { DialogFooter } from "../ui/dialog";
import { Input } from "../ui/input";
import { addChannel } from "@/actions";

export const AddChannelForm = ({
  onSuccess,
}: {
  onSuccess: (channelId: number) => void;
}) => {
  // "Back" returns to the address field until the next result arrives.
  const [leftState, setLeftState] = useState<object>();
  const [state, formAction, isPending] = useActionState(
    (state: Parameters<typeof addChannel>[0], formData: FormData) =>
      // Without the choice that was left, or an error would bring it back.
      addChannel(state === leftState ? { ...state, feeds: undefined } : state, formData),
    { status: "", message: "", feedUrl: "" }
  );
  // An effect, so a request from a dismissed dialog can't close a reopened one.
  useEffect(() => {
    if (state.channelId !== undefined) onSuccess(state.channelId);
  }, [state, onSuccess]);
  const failed = state.status === "error" && state !== leftState;
  const feeds = state === leftState ? undefined : state.feeds;

  return (
    <form action={formAction} className="grid gap-4">
      {feeds ? (
        <fieldset
          className="grid min-w-0 gap-2"
          aria-describedby={failed ? "feedUrl-error" : undefined}
        >
          <legend className="mb-2 text-sm font-medium">
            This site has several feeds. Choose one:
          </legend>
          {feeds.map(({ url, title }, index) => (
            <label
              key={url}
              className="flex min-w-0 items-start gap-3 rounded-md border p-3 text-sm wrap-anywhere has-checked:bg-accent"
            >
              <input
                type="radio"
                name="feedUrl"
                value={url}
                defaultChecked={
                  feeds.some((feed) => feed.url === state.feedUrl)
                    ? url === state.feedUrl
                    : index === 0
                }
                // The address field had the focus and is gone now.
                autoFocus={index === 0}
                className="mt-0.5 size-4 shrink-0 accent-primary"
              />
              <span className="min-w-0">
                <bdi className="block">{title}</bdi>
                {title !== url && (
                  <span className="block text-xs text-muted-foreground">
                    {url}
                  </span>
                )}
              </span>
            </label>
          ))}
        </fieldset>
      ) : (
        <div className="grid gap-2">
          <label htmlFor="feedUrl" className="text-sm font-medium">
            Website or feed address
          </label>
          {/* Not type="url", which refuses "example.com". React resets the form
              after an action; defaultValue keeps the address. */}
          <Input
            id="feedUrl"
            name="feedUrl"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            autoFocus
            placeholder="example.com"
            defaultValue={state.site ?? state.feedUrl}
            aria-invalid={failed}
            aria-describedby={failed ? "feedUrl-error" : undefined}
          />
        </div>
      )}
      {failed && (
        <p id="feedUrl-error" role="alert" className="text-sm text-destructive">
          {state.message}
        </p>
      )}
      <DialogFooter>
        {feeds && (
          <Button
            type="button"
            variant="ghost"
            disabled={isPending}
            onClick={() => setLeftState(state)}
          >
            Back
          </Button>
        )}
        {/* Not disabled while adding, which would drop the keyboard focus. */}
        <Button
          className="aria-disabled:opacity-50"
          aria-disabled={isPending}
          onClick={(event) => isPending && event.preventDefault()}
        >
          {isPending ? "Adding…" : "Add feed"}
        </Button>
      </DialogFooter>
    </form>
  );
};
