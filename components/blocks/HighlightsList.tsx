"use client";

import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { removeHighlight, setNote } from "@/actions";
import { toMarkdown } from "@/lib/highlightsMarkdown";
import type { Highlight, HighlightedArticle } from "@/lib/types";
import { Button } from "../ui/button";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  DialogFooter,
  DialogHeader,
} from "../ui/dialog";
import { Note, NoteButtons } from "./ArticleText";
import { ArticleDate } from "./feed";
import { NoteDialog } from "./NoteDialog";
import { FormError } from "./OptionsMenu";

const CopyButton = ({
  articles,
  label,
}: {
  articles: HighlightedArticle[];
  label: string;
}) => {
  const [result, setResult] = useState("");
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(toMarkdown(articles));
          setResult("Copied");
        } catch {
          setResult("Could not copy");
        }
        setTimeout(() => setResult(""), 3000);
      }}
    >
      <span aria-live="polite">{result || label}</span>
    </Button>
  );
};

export const HighlightsList = ({ articles }: { articles: HighlightedArticle[] }) => {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [editing, setEditing] = useState<Highlight | null>(null);
  const [removing, setRemoving] = useState<Highlight | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const remove = (id: number) =>
    startTransition(async () => {
      const message = await removeHighlight(id).catch((error) => {
        unstable_rethrow(error); // the redirect to sign in
        return "That did not work. Try again";
      });
      setError(message);
      if (!message) setRemoving(null);
    });

  return (
    <div className="mx-auto max-w-[calc(36rem+2rem)] px-4 py-6 wrap-anywhere lg:max-w-[calc(36rem+4rem)] lg:px-8 lg:py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1
          // Where the focus goes once a highlight is gone
          ref={headingRef}
          tabIndex={-1}
          className="font-serif text-[1.75rem] leading-tight font-semibold tracking-tight outline-offset-4 lg:text-4xl"
        >
          Highlights
        </h1>
        {articles.length > 0 && (
          <CopyButton articles={articles} label="Copy all as Markdown" />
        )}
      </div>
      {articles.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Nothing highlighted yet. Select text in an article to highlight it or to
          add a note.
        </p>
      )}
      {articles.map((article) => (
        <section key={article.id} className="space-y-4 border-t py-6">
          <div>
            <h2 dir="auto" className="mb-1 font-serif text-lg leading-snug font-semibold">
              {article.title}
            </h2>
            <div className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
              <bdi>{article.feedName}</bdi>
              <ArticleDate date={article.date} />
              {!article.listId && <span>No longer in zenread</span>}
            </div>
          </div>
          <ul className="space-y-4">
            {article.highlights.map((highlight) => {
              const quote = (
                <span className="bg-marker box-decoration-clone py-0.5 whitespace-pre-line">
                  {highlight.quote}
                </span>
              );
              return (
                <li key={highlight.id} className="space-y-2">
                  {highlight.quote && (
                    <blockquote dir="auto" className="font-serif text-[1.0625rem] leading-relaxed">
                      {article.listId ? (
                        <Link
                          href={`/channel/${article.listId}/${article.id}#highlight-${highlight.id}`}
                          prefetch={false}
                        >
                          {quote}
                        </Link>
                      ) : (
                        quote
                      )}
                    </blockquote>
                  )}
                  {highlight.note && <Note>{highlight.note}</Note>}
                  <NoteButtons
                    hasNote={Boolean(highlight.note)}
                    onEdit={() => setEditing(highlight)}
                    onRemove={() => {
                      setError("");
                      setRemoving(highlight);
                    }}
                  />
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap gap-2">
            <CopyButton articles={[article]} label="Copy as Markdown" />
            {article.listId ? (
              <Button variant="outline" size="sm" asChild>
                <Link href={`/channel/${article.listId}/${article.id}`}>Open article</Link>
              </Button>
            ) : (
              article.link && (
                <Button variant="outline" size="sm" asChild>
                  <a href={article.link} target="_blank" rel="noopener noreferrer">
                    Open original
                  </a>
                </Button>
              )
            )}
          </div>
        </section>
      ))}

      {editing && (
        <NoteDialog
          title={editing.note ? "Edit note" : "Add a note"}
          quote={editing.quote}
          note={editing.note}
          required={!editing.quote}
          onSave={async (note) => {
            const message = await setNote(editing.id, note);
            if (!message) setEditing(null);
            return message;
          }}
          onClose={() => setEditing(null)}
        />
      )}
      <AlertDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
      >
        <AlertDialogContent finalFocus={() => headingRef.current}>
          <DialogHeader>
            <AlertDialogTitle>
              {removing?.quote ? "Remove this highlight?" : "Remove this note?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {removing?.quote && removing.note
                ? "Its note is removed too. You cannot undo this."
                : "You cannot undo this."}
            </AlertDialogDescription>
          </DialogHeader>
          <FormError>{error}</FormError>
          <DialogFooter>
            <AlertDialogClose render={<Button type="button" variant="outline" />}>
              Cancel
            </AlertDialogClose>
            <Button
              className="aria-disabled:opacity-50"
              aria-disabled={pending}
              onClick={() => removing && !pending && remove(removing.id)}
            >
              {pending ? "Removing…" : "Remove"}
            </Button>
          </DialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
