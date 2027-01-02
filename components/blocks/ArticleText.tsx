"use client";

import { PencilSquareIcon, Square2StackIcon, TrashIcon } from "@heroicons/react/24/outline";
import { type MouseEvent, type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { type ArticleText as Text, indexText, type Span } from "@/lib/articleText";
import { quoteOf, rectsOf, toRange } from "@/lib/textRange";
import type { ArticleDetails, Highlight } from "@/lib/types";
import { Button } from "../ui/button";
import styles from "./ItemContent.module.css";
import { type Editing, Note, NoteButtons, NoteDialog } from "./Notes";
import { PopoverButton, TextPopover } from "./TextPopover";
import { useChosenText } from "./useChosenText";
import { type Passage, type Status, useHighlights } from "./useHighlights";

type RootRef = RefObject<HTMLDivElement | null>;

const usePaint = (rootRef: RootRef, name: string, spans: Span[], priority = 0) =>
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !("highlights" in CSS)) return;
    const painted = new window.Highlight(...spans.map((span) => toRange(root, span)));
    painted.priority = priority;
    CSS.highlights.set(name, painted);
    return () => {
      CSS.highlights.delete(name);
    };
  }, [rootRef, name, spans, priority]);

const usePaintedPassages = (rootRef: RootRef, passages: Passage[]) => {
  const [marked, noted] = useMemo(() => {
    const spans = (hasNote: boolean) =>
      passages
        .filter(({ highlight }) => Boolean(highlight.note) === hasNote)
        .flatMap(({ span }) => span ?? []);
    return [spans(false), spans(true)];
  }, [passages]);
  usePaint(rootRef, "marked", marked);
  usePaint(rootRef, "noted", noted);
};

const NOTHING: Span[] = [];

// Links on the page with all highlights end in #highlight-<id>: scrolls there once,
// and marks it for a moment.
const useLinkedPassage = (rootRef: RootRef, isReady: boolean, passages: Passage[]) => {
  const [found, setFound] = useState(NOTHING);
  usePaint(rootRef, "found", found, 1);

  const wasFound = useRef(false);
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !isReady || wasFound.current) return;
    wasFound.current = true;
    const id = Number(location.hash.match(/^#highlight-(\d+)$/)?.[1]);
    const span = passages.find(({ highlight }) => highlight.id === id)?.span;
    const view = root.closest("[data-scroll]");
    if (!span || !view) return;

    const { top } = toRange(root, span).getBoundingClientRect();
    view.scrollTop += top - view.getBoundingClientRect().top - view.clientHeight / 3;
    setFound([span]);
    setTimeout(() => setFound(NOTHING), 1500);
  }, [rootRef, isReady, passages]);
};

// Scrolls to the footnote, or back from it. The link opens the website as usual if
// the feed left that place out, or if the reader asks for a new tab.
const jump = (event: MouseEvent, root: HTMLElement) => {
  const { target, ctrlKey, metaKey, shiftKey, altKey } = event;
  if (!(target instanceof Element) || ctrlKey || metaKey || shiftKey || altKey) return;
  const anchor = target.closest("[data-jump]")?.getAttribute("data-jump");
  const place = anchor && root.querySelector(`[data-anchor="${CSS.escape(anchor)}"]`);
  if (!(place instanceof HTMLElement)) return;
  event.preventDefault();
  place.scrollIntoView();
  // Keyboards and screen readers go on from there. Links can have the focus already.
  if (place.tabIndex < 0) place.tabIndex = -1;
  place.focus({ preventScroll: true });
};

// Closes a pop-over with Escape or a click beside it.
const useDismiss = (isOpen: boolean, wasJustTaken: () => boolean, close: () => void) => {
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });

  useEffect(() => {
    if (!isOpen) return;
    const listening = new AbortController();
    const { signal } = listening;
    document.addEventListener(
      "keydown",
      ({ key }) => {
        if (key === "Escape") closeRef.current();
      },
      { signal }
    );
    document.addEventListener(
      "click",
      ({ target }) => {
        if (target instanceof Element && target.closest("[data-text-popover]")) return;
        // Selecting something else keeps its own pop-over.
        if (!wasJustTaken() && getSelection()?.isCollapsed) closeRef.current();
      },
      { capture: true, signal } // before a click on a highlight opens it
    );
    return () => listening.abort();
  }, [isOpen, wasJustTaken]);
};

const StatusNote = ({ status, onClose }: { status: Status | null; onClose: () => void }) => {
  const undo = status?.kind === "done" ? status.undo : undefined;
  return (
    // Stays in sight while the article scrolls, and takes no room.
    <div className="pointer-events-none sticky bottom-3 z-10 flex h-0 items-end justify-center">
      <div role={status?.kind === "error" ? "alert" : "status"}>
        {status && (
          <p className="pointer-events-auto flex items-center gap-1 rounded-md border border-input bg-popover px-4 py-1 text-sm text-popover-foreground shadow-sheet">
            <span className={status.kind === "error" ? "py-2 text-destructive" : "py-2"}>
              {status.text}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="-mr-3 h-11"
              onClick={undo ?? onClose}
            >
              {undo ? "Undo" : "Close"}
            </Button>
          </p>
        )}
      </div>
    </div>
  );
};

const TEASERS = {
  cut: "This is only a teaser.",
  short: "This may be only a teaser.",
  empty: "This feed sent no text.",
};

const Content = ({ body }: Pick<ArticleDetails, "body">) =>
  body ? (
    <div
      dir={body.direction}
      className={styles.itemContent}
      dangerouslySetInnerHTML={{ __html: body.html }}
    />
  ) : (
    <p className="text-sm text-muted-foreground">
      This article is too long to show here. Open the original to read it.
    </p>
  );

const Teaser = ({ kind, site, link }: { kind: keyof typeof TEASERS; site: string; link: string }) => (
  <p className="mt-8 rounded-md border px-4 py-3 text-sm text-muted-foreground">
    {TEASERS[kind]}{" "}
    <a
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      className="text-foreground underline underline-offset-4"
    >
      Read the full article on <bdi>{site}</bdi>
    </a>
  </p>
);

// The text of an article with its highlights, and the notes on all of it.
export const ArticleText = ({
  article,
  highlights,
}: {
  article: ArticleDetails;
  highlights: Highlight[];
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  // Known in the browser only, once the HTML is in the page
  const [text, setText] = useState<Text | null>(null);
  useEffect(() => {
    setText(rootRef.current && indexText(rootRef.current.textContent));
  }, [article.body?.html]);

  const { notes, passages, status, setStatus, highlight, remove, addNote, editNote, copy } =
    useHighlights(rootRef, text, article.id, highlights);
  const { chosen, setChosen, clear, wasJustTaken } = useChosenText(rootRef);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const open = passages.find(({ highlight }) => highlight.id === openId);
  const missing = text ? passages.filter(({ span }) => !span) : [];

  usePaintedPassages(rootRef, passages);
  usePaint(
    rootRef,
    "chosen",
    useMemo(() => (chosen?.taken ? [chosen.span] : NOTHING), [chosen]),
    2
  );
  useLinkedPassage(rootRef, text !== null, passages);

  const isOpen = chosen !== null || openId !== null;
  const close = () => {
    clear();
    setOpenId(null);
  };
  useDismiss(isOpen, wasJustTaken, close);

  useEffect(() => {
    if (status?.kind !== "done") return;
    const timer = setTimeout(() => setStatus(null), 10_000);
    return () => clearTimeout(timer);
  }, [status, setStatus]);

  const edit = ({ id, quote, note }: Highlight) =>
    setEditing({ quote, note, save: (note) => editNote(id, note) });
  const quoteChosen = () =>
    rootRef.current && chosen ? quoteOf(rootRef.current, chosen.span) : "";
  // Each choice in a pop-over also closes it.
  const choose = (action: () => void) => {
    action();
    close();
  };

  const onClick = (event: MouseEvent) => {
    const { target, clientX: x, clientY: y } = event;
    const root = rootRef.current;
    if (!root) return;
    if (target instanceof Element && target.closest("a, summary")) return jump(event, root);
    // A click that closes a pop-over opens no other.
    if (isOpen || wasJustTaken() || !getSelection()?.isCollapsed) return;
    const isHit = (span: Span) =>
      rectsOf(toRange(root, span)).some(
        ({ left, right, top, bottom }) =>
          x >= left - 2 && x <= right + 2 && y >= top - 4 && y <= bottom + 4
      );
    const hit = passages.find(
      ({ span, highlight }) => highlight.id > 0 && span && isHit(span) // else still being added
    );
    if (hit) setOpenId(hit.highlight.id);
  };

  return (
    <div className="relative">
      {/* Keyboards reach the same on the page with all highlights. */}
      <div ref={rootRef} onClick={onClick}>
        <Content body={article.body} />
      </div>
      {article.teaser && <Teaser {...article.teaser} link={article.link} />}

      <section aria-label="Your notes" className="mt-10 space-y-4 border-t pt-5">
        {[...missing.map(({ highlight }) => highlight), ...notes].map((highlight) => (
          <div key={highlight.id} className="space-y-2">
            {highlight.quote && (
              <>
                <p className="text-sm text-muted-foreground">
                  You highlighted this before the article changed:
                </p>
                <blockquote dir="auto" className="font-serif whitespace-pre-line">
                  {highlight.quote}
                </blockquote>
              </>
            )}
            {highlight.note && <Note>{highlight.note}</Note>}
            {highlight.id > 0 && (
              <NoteButtons
                hasNote={Boolean(highlight.note)}
                onEdit={() => edit(highlight)}
                onRemove={() => remove(highlight)}
              />
            )}
          </div>
        ))}
        {notes.length === 0 && (
          <Button
            id="add-note"
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setEditing({ quote: "", note: "", save: (note) => addNote(null, note) })
            }
          >
            Add a note on this article
          </Button>
        )}
      </section>

      {chosen && (
        <TextPopover
          rootRef={rootRef}
          span={chosen.span}
          onChange={chosen.taken ? (span) => setChosen({ span, taken: true }) : undefined}
          label="Selected text"
        >
          <PopoverButton
            label="Highlight"
            data-action="highlight"
            onClick={() => choose(() => highlight(chosen.span))}
          >
            <span
              aria-hidden
              className="grid size-5 place-items-center rounded-[3px] bg-marker font-serif text-sm leading-none font-medium"
            >
              A
            </span>
          </PopoverButton>
          <PopoverButton
            label="Add note"
            onClick={() =>
              choose(() =>
                setEditing({
                  quote: quoteChosen(),
                  note: "",
                  save: (note) => addNote(chosen.span, note),
                })
              )
            }
          >
            <PencilSquareIcon />
          </PopoverButton>
          <PopoverButton label="Copy" onClick={() => choose(() => void copy(quoteChosen()))}>
            <Square2StackIcon />
          </PopoverButton>
        </TextPopover>
      )}
      {!chosen && open?.span && (
        <TextPopover rootRef={rootRef} span={open.span} label="Highlight">
          {open.highlight.note && (
            <p
              dir="auto"
              className="max-h-32 max-w-80 overflow-y-auto px-2 pt-2 pb-1 font-serif whitespace-pre-line pointer-coarse:px-3"
            >
              {open.highlight.note}
            </p>
          )}
          <PopoverButton
            label={open.highlight.note ? "Edit note" : "Add note"}
            onClick={() => choose(() => edit(open.highlight))}
          >
            <PencilSquareIcon />
          </PopoverButton>
          <PopoverButton
            label="Copy"
            onClick={() => choose(() => void copy(open.highlight.quote))}
          >
            <Square2StackIcon />
          </PopoverButton>
          <PopoverButton
            label="Remove highlight"
            onClick={() => choose(() => remove(open.highlight))}
          >
            <TrashIcon />
          </PopoverButton>
        </TextPopover>
      )}

      <StatusNote status={status} onClose={() => setStatus(null)} />
      {editing && (
        <NoteDialog
          editing={editing}
          onClose={() => setEditing(null)}
          finalFocus={() => document.getElementById("add-note") ?? document.querySelector("main")}
        />
      )}
    </div>
  );
};
