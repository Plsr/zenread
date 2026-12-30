"use client";

import { unstable_rethrow } from "next/navigation";
import {
  startTransition,
  useEffect,
  useMemo,
  useOptimistic,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { addHighlight, removeHighlight, saveArticle, setNote } from "@/actions";
import {
  type ArticleText as Text,
  findQuote,
  indexText,
  overlaps,
  positionOf,
  type Span,
} from "@/lib/articleText";
import { report } from "@/lib/itemChange";
import { keptLists } from "@/lib/keptLists";
import { quoteOf, rectsOf, toRange } from "@/lib/textRange";
import type { ArticleDetails, Highlight } from "@/lib/types";
import { MAX_LENGTH } from "@/lib/util/highlightInput";
import { Button } from "../ui/button";
import { ItemContent } from "./ItemContent";
import { NoteDialog } from "./NoteDialog";
import { TeaserNote } from "./TeaserNote";
import { PopoverButton, TextPopover } from "./TextPopover";
import { useChosenText } from "./useChosenText";

type Props = { article: ArticleDetails; highlights: Highlight[] };
type Change = { add: Highlight; replaces: number[] } | { remove: number };
type Status = { text: string; isError?: boolean; undo?: () => void };
type Editing = { highlight: Highlight } | { quote: string; span: Span | null };

const FAILED = "That did not work. Try again";

const noSubscribe = () => () => {};
// Without this there is no way to show highlights, so none are offered.
const useCanHighlight = () =>
  useSyncExternalStore(
    noSubscribe,
    () => "highlights" in CSS && typeof window.Highlight === "function",
    () => false
  );

const paint = (name: string, root: HTMLElement, spans: Span[], priority = 0) => {
  const ranges = new window.Highlight(...spans.map((span) => toRange(root, span)));
  ranges.priority = priority;
  CSS.highlights.set(name, ranges);
};

// The text of an article with its highlights, and the notes on all of it.
export const ArticleText = ({ article, highlights }: Props) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const canHighlight = useCanHighlight();
  // Known in the browser only, once the HTML is in the page
  const [text, setText] = useState<Text | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  // The ids of highlights added here, by the temporary ones
  const added = useRef(new Map<number, Promise<number | null>>());
  const { chosen, setChosen, clear, wasJustTaken } = useChosenText(rootRef, canHighlight);

  // Shows a change at once; the action brings the new list, or it goes back.
  const [current, change] = useOptimistic(highlights, (list, change: Change) =>
    "remove" in change
      ? list.filter(({ id }) => id !== change.remove)
      : [...list.filter(({ id }) => !change.replaces.includes(id)), change.add]
  );
  const notes = current.filter(({ quote }) => !quote);
  const passages = useMemo(
    () =>
      current
        .filter(({ quote }) => quote)
        .map((highlight) => ({
          highlight,
          span: text && findQuote(text, highlight.quote, highlight.position),
        })),
    [current, text]
  );
  const missing = text ? passages.filter(({ span }) => !span) : [];
  const open = passages.find(({ highlight }) => highlight.id === openId);

  const html = article.body?.html;
  useEffect(() => {
    setText(rootRef.current && indexText(rootRef.current.textContent));
  }, [html]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !canHighlight) return;
    const spans = (noted: boolean) =>
      passages.flatMap(({ highlight, span }) =>
        span && Boolean(highlight.note) === noted ? [span] : []
      );
    paint("marked", root, spans(false));
    paint("noted", root, spans(true));
    return () => {
      CSS.highlights.delete("marked");
      CSS.highlights.delete("noted");
    };
  }, [passages, canHighlight]);

  useEffect(() => {
    if (!rootRef.current || !chosen?.taken) return;
    paint("chosen", rootRef.current, [chosen.span], 2);
    return () => {
      CSS.highlights.delete("chosen");
    };
  }, [chosen]);

  // Links on the page with all highlights end in #highlight-<id>.
  const wasFound = useRef(false);
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !text || wasFound.current) return;
    wasFound.current = true;
    const id = Number(location.hash.match(/^#highlight-(\d+)$/)?.[1]);
    const span = passages.find(({ highlight }) => highlight.id === id)?.span;
    const view = root.closest("[data-scroll]");
    if (!span || !view) return;

    const { top } = toRange(root, span).getBoundingClientRect();
    view.scrollTop += top - view.getBoundingClientRect().top - view.clientHeight / 3;
    if (!canHighlight) return;
    paint("found", root, [span], 1);
    setTimeout(() => CSS.highlights.delete("found"), 1500);
  }, [text, passages, canHighlight]);

  useEffect(() => {
    if (!status || status.isError) return;
    const timer = setTimeout(() => setStatus(null), 10_000);
    return () => clearTimeout(timer);
  }, [status]);

  const isOpen = Boolean(chosen || openId !== null);
  useEffect(() => {
    if (!isOpen) return;
    const close = () => {
      clear();
      setOpenId(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    // Selecting something else keeps its own pop-over.
    const onClick = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest("[data-text-popover]")) return;
      if (wasJustTaken() || !getSelection()?.isCollapsed) return;
      close();
    };
    document.addEventListener("keydown", onKeyDown);
    // Before a click on a highlight opens it
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("click", onClick, true);
    };
  }, [isOpen, clear, wasJustTaken]);

  const run = (action: () => Promise<Status | null>) => {
    setStatus(null);
    startTransition(async () => {
      try {
        setStatus(await action());
      } catch (error) {
        unstable_rethrow(error); // the redirect to sign in
        setStatus({ text: FAILED, isError: true });
      }
    });
  };

  const undoAdd = (id: number, unsave: boolean) =>
    run(async () => {
      change({ remove: id });
      const error = await removeHighlight(id);
      if (error) return { text: error, isError: true };
      if (unsave) {
        keptLists.forgetSaved();
        const { error, confirm } = await saveArticle(article.id, false);
        if (!error && !confirm) report(article.id, { saved: false });
      }
      return null;
    });

  // Highlights that overlap become one, with the notes of all, unless that would
  // be longer than one may be.
  const add = async (span: Span | null, note: string): Promise<Status> => {
    const root = rootRef.current;
    const merge = (covered: typeof passages) => {
      const spans = [span, ...covered.map((passage) => passage.span)].filter(
        (span) => span !== null
      );
      const whole = span && {
        start: Math.min(...spans.map(({ start }) => start)),
        end: Math.max(...spans.map(({ end }) => end)),
      };
      return {
        quote: whole && root ? quoteOf(root, whole) : "",
        position: whole && text ? positionOf(text, whole.start) : 0,
        note: [...covered.map((passage) => passage.highlight.note), note]
          .filter(Boolean)
          .join("\n\n"),
      };
    };
    let covered = passages.filter(
      (passage) => span && passage.span && overlaps(passage.span, span)
    );
    let highlight = merge(covered);
    if (highlight.quote.length > MAX_LENGTH || highlight.note.length > MAX_LENGTH) {
      covered = [];
      highlight = merge(covered);
    }
    const replaces = covered.map((passage) => passage.highlight.id);

    const temporaryId = -Date.now(); // until it has its own
    change({ add: { id: temporaryId, ...highlight }, replaces });
    // Some of the others may still be on their way.
    const sent = Promise.all(replaces.map((id) => added.current.get(id) ?? id)).then(
      (ids) => addHighlight(article.id, highlight, ids.filter((id) => id !== null))
    );
    added.current.set(
      temporaryId,
      sent.then(
        (result) => ("id" in result && result.id) || null,
        () => null
      )
    );
    keptLists.forgetSaved();
    const result = await sent;
    if (!("id" in result) || result.id === undefined) {
      return { text: result.error, isError: true };
    }
    const { id, saved, wasSaved } = result;
    if (saved && !wasSaved) report(article.id, { saved: true });
    const done = span ? "Highlighted" : "Note added";
    return {
      text: !saved
        ? `${done}. The article itself is not saved: your saved articles have reached their limit`
        : wasSaved
          ? done
          : `${done}, article saved`,
      // Not if it took the place of others, which would be gone.
      undo: replaces.length ? undefined : () => undoAdd(id, saved && !wasSaved),
    };
  };

  const remove = (highlight: Highlight) =>
    run(async () => {
      change({ remove: highlight.id });
      const error = await removeHighlight(highlight.id);
      if (error) return { text: error, isError: true };
      return {
        text: highlight.quote ? "Highlight removed" : "Note removed",
        undo: () =>
          run(async () => {
            const { quote, position, note } = highlight;
            change({ add: { ...highlight, id: -Date.now() }, replaces: [] });
            const { error } = await addHighlight(article.id, { quote, position, note });
            return error ? { text: error, isError: true } : null;
          }),
      };
    });

  const copy = async (quote: string) => {
    try {
      await navigator.clipboard.writeText(quote);
      setStatus({ text: "Copied" });
    } catch {
      setStatus({ text: "Could not copy the text", isError: true });
    }
  };

  // Returns an error message, if any.
  const save = async (note: string) => {
    if (!editing) return "";
    if ("highlight" in editing) {
      const error = await setNote(editing.highlight.id, note);
      if (error) return error;
      setStatus({ text: "Note saved" });
    } else {
      const status = await add(editing.span, note);
      if (status.isError) return status.text;
      setStatus(status);
    }
    setEditing(null);
    return "";
  };

  const openAt = (event: React.MouseEvent) => {
    if (event.target instanceof Element && event.target.closest("a, summary")) return;
    if (!canHighlight || wasJustTaken() || !getSelection()?.isCollapsed) return;
    const { clientX: x, clientY: y } = event;
    const hit = passages.find(
      ({ span, highlight }) =>
        span &&
        highlight.id > 0 && // else it is still being added
        rootRef.current &&
        rectsOf(toRange(rootRef.current, span)).some(
          (rect) =>
            x >= rect.left - 2 && x <= rect.right + 2 && y >= rect.top - 4 && y <= rect.bottom + 4
        )
    );
    // A click that closes a pop-over opens no other.
    if (hit && !isOpen) setOpenId(hit.highlight.id);
  };

  return (
    <div className="relative">
      {/* Keyboards reach the same on the page with all highlights. */}
      <div ref={rootRef} onClick={openAt}>
        <ItemContent body={article.body} />
      </div>
      {article.teaser && <TeaserNote teaser={article.teaser} link={article.link} />}

      <section aria-label="Your notes" className="mt-10 space-y-4 border-t pt-5">
        {missing.map(({ highlight }) => (
          <div key={highlight.id} className="space-y-2">
            <p className="text-sm text-muted-foreground">
              You highlighted this before the article changed:
            </p>
            <blockquote dir="auto" className="font-serif whitespace-pre-line">
              {highlight.quote}
            </blockquote>
            {highlight.note && <Note>{highlight.note}</Note>}
            <NoteButtons
              hasNote={Boolean(highlight.note)}
              onEdit={() => setEditing({ highlight })}
              onRemove={() => remove(highlight)}
            />
          </div>
        ))}
        {notes.map((highlight) => (
          <div key={highlight.id} className="space-y-2">
            <Note>{highlight.note}</Note>
            {highlight.id > 0 && (
              <NoteButtons
                hasNote
                onEdit={() => setEditing({ highlight })}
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
            onClick={() => setEditing({ quote: "", span: null })}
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
            data-action="highlight"
            onClick={() => {
              clear();
              run(() => add(chosen.span, ""));
            }}
          >
            <span
              aria-hidden
              className="mr-2 inline-block size-3 rounded-[3px] border border-input bg-marker align-[-1px]"
            />
            Highlight
          </PopoverButton>
          <PopoverButton
            onClick={() => {
              if (!rootRef.current) return;
              const quote = quoteOf(rootRef.current, chosen.span);
              setEditing({ quote, span: chosen.span });
              clear();
            }}
          >
            Note
          </PopoverButton>
          <PopoverButton
            onClick={() => {
              if (rootRef.current) void copy(quoteOf(rootRef.current, chosen.span));
              clear();
            }}
          >
            Copy
          </PopoverButton>
        </TextPopover>
      )}
      {!chosen && open?.span && (
        <TextPopover rootRef={rootRef} span={open.span} label="Highlight">
          {open.highlight.note && (
            <p
              dir="auto"
              className="max-h-32 max-w-80 overflow-y-auto px-3 pt-2 pb-1 font-serif whitespace-pre-line"
            >
              {open.highlight.note}
            </p>
          )}
          <PopoverButton
            onClick={() => {
              setEditing({ highlight: open.highlight });
              setOpenId(null);
            }}
          >
            {open.highlight.note ? "Edit note" : "Add note"}
          </PopoverButton>
          <PopoverButton
            onClick={() => {
              void copy(open.highlight.quote);
              setOpenId(null);
            }}
          >
            Copy
          </PopoverButton>
          <PopoverButton
            onClick={() => {
              remove(open.highlight);
              setOpenId(null);
            }}
          >
            Remove
          </PopoverButton>
        </TextPopover>
      )}

      {/* Stays in sight while the article scrolls, and takes no room. */}
      <div className="pointer-events-none sticky bottom-3 z-10 flex h-0 items-end justify-center">
        <div role={status?.isError ? "alert" : "status"}>
          {status && (
            <p className="pointer-events-auto flex items-center gap-1 rounded-md border border-input bg-popover px-4 py-1 text-sm text-popover-foreground shadow-sheet">
              <span className={status.isError ? "py-2 text-destructive" : "py-2"}>
                {status.text}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="-mr-3 h-11"
                onClick={status.undo ?? (() => setStatus(null))}
              >
                {status.undo ? "Undo" : "Close"}
              </Button>
            </p>
          )}
        </div>
      </div>

      {editing && (
        <NoteDialog
          title={
            "highlight" in editing && editing.highlight.note
              ? "Edit note"
              : ("highlight" in editing ? editing.highlight.quote : editing.quote)
                ? "Add a note"
                : "Note on this article"
          }
          quote={"highlight" in editing ? editing.highlight.quote : editing.quote}
          note={"highlight" in editing ? editing.highlight.note : ""}
          required={"highlight" in editing ? !editing.highlight.quote : !editing.quote}
          onSave={save}
          onClose={() => setEditing(null)}
          finalFocus={() => document.getElementById("add-note") ?? document.querySelector("main")}
        />
      )}
    </div>
  );
};

export const Note = ({ children }: { children: string }) => (
  <p
    dir="auto"
    className="border-s-2 border-input ps-3 font-serif whitespace-pre-line wrap-anywhere"
  >
    {children}
  </p>
);

export const NoteButtons = ({
  hasNote,
  onEdit,
  onRemove,
}: {
  hasNote: boolean;
  onEdit: () => void;
  onRemove: () => void;
}) => (
  <div className="-ml-3 flex">
    <Button type="button" variant="ghost" size="sm" onClick={onEdit}>
      {hasNote ? "Edit note" : "Add note"}
    </Button>
    <Button type="button" variant="ghost" size="sm" onClick={onRemove}>
      Remove
    </Button>
  </div>
);
