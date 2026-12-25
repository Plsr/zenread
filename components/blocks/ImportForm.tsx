"use client";

import { useActionState } from "react";
import { type ImportState, importOpml } from "@/actions";
import { Button } from "../ui/button";
import { Input } from "../ui/input";

const MAX_LISTED = 20;

const feeds = (count: number) => `${count} ${count === 1 ? "feed" : "feeds"}`;

export const ImportForm = () => {
  const [{ error, result }, formAction, isPending] = useActionState<
    ImportState,
    FormData
  >(
    async (_state, formData) => {
      // Next refuses larger requests before the action can say why.
      const file = formData.get("file");
      return file instanceof File && file.size > 1_000_000
        ? { error: "This file is too large. The limit is 1 MB" }
        : // Fails in the browser when offline, or if the file changed since.
          // Not with the last result, which may be long: requests have a limit.
          importOpml({ error: "" }, formData).catch(() => ({
            error: "Could not send the file. Choose it again",
          }));
    },
    { error: "" }
  );

  return (
    <form action={formAction} className="grid gap-4">
      <div className="grid gap-2">
        <label htmlFor="file" className="text-sm font-medium">
          OPML file
        </label>
        {/* No accept: phones grey out .opml files when it is set. */}
        <Input
          id="file"
          name="file"
          type="file"
          required
          aria-invalid={!!error}
          aria-describedby={error ? "file-error" : undefined}
        />
        {error && (
          <p id="file-error" role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
      {/* Not disabled while importing, which would drop the keyboard focus. */}
      <Button
        className="justify-self-start aria-disabled:opacity-50"
        aria-disabled={isPending}
        onClick={(event) => isPending && event.preventDefault()}
      >
        {isPending ? "Importing…" : "Import"}
      </Button>
      <div role="status" className="space-y-1 text-sm">
        {result && (
          <>
            <p className="font-medium">
              {feeds(result.added)} added
              {result.added > 0 && ". Their articles arrive over the next minutes"}
            </p>
            {result.skipped > 0 && <p>{feeds(result.skipped)} skipped, already in your list</p>}
            {result.overLimit > 0 && (
              <p>{feeds(result.overLimit)} not added, over the limit</p>
            )}
            {result.invalid.length > 0 && (
              <>
                <p>{feeds(result.invalid.length)} not added, no valid address:</p>
                <ul className="list-disc pl-5 text-muted-foreground wrap-anywhere">
                  {result.invalid.slice(0, MAX_LISTED).map((name, index) => (
                    <li key={index}>
                      <bdi>{name.slice(0, 200)}</bdi>
                    </li>
                  ))}
                  {result.invalid.length > MAX_LISTED && (
                    <li>and {result.invalid.length - MAX_LISTED} more</li>
                  )}
                </ul>
              </>
            )}
            {result.added + result.skipped + result.overLimit + result.invalid.length === 0 && (
              <p>The file lists no feeds.</p>
            )}
          </>
        )}
      </div>
    </form>
  );
};
