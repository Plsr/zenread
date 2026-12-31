"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { removeHighlight, setNote } from "@/actions";
import { toMarkdown } from "@/lib/highlightsMarkdown";
import type { Highlight, HighlightedArticle } from "@/lib/types";
import { Button, buttonClass } from "../ui/button";
import { ConfirmDialog } from "../ui/form";
import { ArticleMeta } from "./ArticleMeta";
import { Note, NoteButtons, NoteDialog } from "./Notes";

const CopyButton = ({ articles, label }: { articles: HighlightedArticle[]; label: string }) => {
  const [result, setResult] = useState("");
  const copy = async () => {
    await navigator.clipboard.writeText(toMarkdown(articles)).then(
      () => setResult("Copied"),
      () => setResult("Could not copy")
    );
    setTimeout(() => setResult(""), 3000);
  };
  return (
    <Button type="button" variant="outline" size="sm" onClick={() => void copy()}>
      <span aria-live="polite">{result || label}</span>
    </Button>
  );
};

const Quote = ({ highlight: { id, quote }, href }: { highlight: Highlight; href: string | null }) => {
  const text = (
    <span className="bg-marker box-decoration-clone py-0.5 whitespace-pre-line">{quote}</span>
  );
  return (
    <blockquote dir="auto" className="font-serif text-[1.0625rem] leading-relaxed">
      {href ? (
        <Link href={`${href}#highlight-${id}`} prefetch={false}>
          {text}
        </Link>
      ) : (
        text
      )}
    </blockquote>
  );
};

const Article = ({
  article,
  onEdit,
  onRemove,
}: {
  article: HighlightedArticle;
  onEdit: (highlight: Highlight) => void;
  onRemove: (highlight: Highlight) => void;
}) => {
  const { id, listId, title, feedName, date, link, highlights } = article;
  const href = listId && `/channel/${listId}/${id}`; // null if it is gone
  const button = buttonClass({ variant: "outline", size: "sm" });

  return (
    <section className="space-y-4 border-t py-6">
      <div>
        <h2 dir="auto" className="mb-1 font-serif text-lg leading-snug font-semibold">
          {title}
        </h2>
        <ArticleMeta feedName={feedName} date={date}>
          {!href && <span>No longer in zenread</span>}
        </ArticleMeta>
      </div>
      <ul className="space-y-4">
        {highlights.map((highlight) => (
          <li key={highlight.id} className="space-y-2">
            {highlight.quote && <Quote highlight={highlight} href={href} />}
            {highlight.note && <Note>{highlight.note}</Note>}
            <NoteButtons
              hasNote={Boolean(highlight.note)}
              onEdit={() => onEdit(highlight)}
              onRemove={() => onRemove(highlight)}
            />
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <CopyButton articles={[article]} label="Copy as Markdown" />
        {href && (
          <Link href={href} className={button}>
            Open article
          </Link>
        )}
        {!href && link && (
          <a href={link} target="_blank" rel="noopener noreferrer" className={button}>
            Open original
          </a>
        )}
      </div>
    </section>
  );
};

export const HighlightsList = ({ articles }: { articles: HighlightedArticle[] }) => {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [editing, setEditing] = useState<Highlight | null>(null);
  const [removing, setRemoving] = useState<Highlight | null>(null);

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
        {articles.length > 0 && <CopyButton articles={articles} label="Copy all as Markdown" />}
      </div>
      {articles.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Nothing highlighted yet. Select text in an article to highlight it or to add a note.
        </p>
      )}
      {articles.map((article) => (
        <Article key={article.id} article={article} onEdit={setEditing} onRemove={setRemoving} />
      ))}

      {editing && (
        <NoteDialog
          editing={{ ...editing, save: (note) => setNote(editing.id, note) }}
          onClose={() => setEditing(null)}
        />
      )}
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={() => setRemoving(null)}
        title={removing?.quote ? "Remove this highlight?" : "Remove this note?"}
        description={
          removing?.quote && removing.note
            ? "Its note is removed too. You cannot undo this."
            : "You cannot undo this."
        }
        submit="Remove"
        pendingLabel="Removing…"
        action={() => removeHighlight(removing?.id ?? 0)}
        onSuccess={() => setRemoving(null)}
        finalFocus={() => headingRef.current}
      />
    </div>
  );
};
