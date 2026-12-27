"use client";

import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";
import { showFullText } from "@/actions";
import { Button } from "../ui/button";
import { ItemContent } from "./ItemContent";

// The article as the feed sent it (children) or, on request, the text from its
// own page. The button stays the same element, so it keeps the keyboard focus.
export const FullText = ({
  itemId,
  link,
  actions,
  children,
}: {
  itemId: number;
  link: string; // may be empty
  actions: React.ReactNode; // the other buttons of the article
  children: React.ReactNode;
}) => {
  const [full, setFull] = useState<Awaited<ReturnType<typeof showFullText>>>();
  const [shown, setShown] = useState(false);
  const [pending, startTransition] = useTransition();
  const loaded = full && "body" in full ? full : undefined;
  const visible = shown ? loaded : undefined;
  const error = full && "error" in full ? full.error : "";

  const toggle = () => {
    if (pending) return;
    if (loaded) {
      setShown(!shown);
      return;
    }
    startTransition(async () => {
      const result = await showFullText(itemId).catch((error) => {
        unstable_rethrow(error); // the redirect to sign in
        return { error: "Could not load the full article" };
      });
      setFull(result);
      setShown(true);
    });
  };

  return (
    <>
      <div className="mb-8 space-y-2 text-sm">
        <div className="flex flex-wrap items-start gap-2">
          {actions}
          {link && (
            <Button
              variant="outline"
              size="sm"
              className="aria-disabled:opacity-50"
              aria-disabled={pending}
              onClick={toggle}
            >
              {pending
                ? "Loading…"
                : visible
                  ? "Show the feed’s version"
                  : "Load full article"}
            </Button>
          )}
        </div>
        <p role="status" className="text-muted-foreground">
          {visible &&
            `Extracted from the original page on ${visible.date}. Parts may be missing.`}
        </p>
        {error && !pending && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
      </div>
      {visible ? <ItemContent body={visible.body} /> : children}
      {visible && (
        <p className="mt-8 border-t pt-4 text-sm text-muted-foreground">
          End of the extracted text.{" "}
          <a
            href={link}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-4"
          >
            Open original
          </a>
        </p>
      )}
    </>
  );
};
