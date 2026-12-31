import { type RefObject, startTransition, useMemo, useOptimistic, useRef, useState } from "react";
import { addHighlight, removeHighlight, saveArticle, setNote } from "@/actions";
import {
  type ArticleText,
  findQuote,
  overlaps,
  positionOf,
  type Span,
} from "@/lib/articleText";
import { MAX_LENGTH } from "@/lib/highlightInput";
import { keptLists, report } from "@/lib/keptLists";
import { quoteOf } from "@/lib/textRange";
import type { Highlight, Result } from "@/lib/types";
import { attempt } from "../ui/form";

type Done = { kind: "done"; text: string; undo?: () => void };
export type Status = Done | { kind: "error"; text: string };
export type Passage = { highlight: Highlight; span: Span | null }; // null: no longer in the text
type Change =
  | { kind: "add"; highlight: Highlight; replaces: number[] }
  | { kind: "remove"; id: number };

const applyChange = (list: Highlight[], change: Change) =>
  change.kind === "remove"
    ? list.filter(({ id }) => id !== change.id)
    : [...list.filter(({ id }) => !change.replaces.includes(id)), change.highlight];

// Highlights that overlap become one, with the notes of all.
const merge = (root: HTMLElement, text: ArticleText, span: Span, note: string, covered: Passage[]) => {
  const spans = [span, ...covered.flatMap((passage) => passage.span ?? [])];
  const whole = {
    start: Math.min(...spans.map(({ start }) => start)),
    end: Math.max(...spans.map(({ end }) => end)),
  };
  const notes = [...covered.map(({ highlight }) => highlight.note), note];
  return {
    quote: quoteOf(root, whole),
    position: positionOf(text, whole.start),
    note: notes.filter(Boolean).join("\n\n"),
  };
};

const savedText = (done: string, { saved, wasSaved }: { saved: boolean; wasSaved: boolean }) => {
  if (wasSaved) return done;
  return saved
    ? `${done}, article saved`
    : `${done}. The article itself is not saved: your saved articles have reached their limit`;
};

// The highlights and notes of an article, and what the reader can do with them.
export const useHighlights = (
  rootRef: RefObject<HTMLElement | null>,
  text: ArticleText | null,
  articleId: number,
  highlights: Highlight[]
) => {
  const [status, setStatus] = useState<Status | null>(null);
  // Shows a change at once; the action brings the new list, or it goes back.
  const [current, change] = useOptimistic(highlights, applyChange);
  // The ids of highlights added here, by the temporary ones
  const added = useRef(new Map<number, Promise<number | null>>());

  const passages = useMemo(
    () =>
      current
        .filter(({ quote }) => quote)
        .map((highlight): Passage => ({
          highlight,
          span: text && findQuote(text, highlight.quote, highlight.position),
        })),
    [current, text]
  );

  const run = (action: () => Promise<Result<Done | null>>) => {
    setStatus(null);
    startTransition(async () => {
      const result = await attempt(action);
      setStatus(result.ok ? result.data : { kind: "error", text: result.error });
    });
  };

  const undoAdd = (id: number, unsave: boolean) =>
    run(async () => {
      change({ kind: "remove", id });
      const result = await removeHighlight(id);
      if (!result.ok) return result;
      if (unsave) {
        keptLists.forgetSaved();
        const result = await saveArticle(articleId, { saved: false, confirmed: false });
        if (result.ok && result.data === "done") report(articleId, { saved: false });
      }
      return { ok: true, data: null };
    });

  // Without a span, a note on the whole article
  const add = async (span: Span | null, note: string): Promise<Result<Done>> => {
    const root = rootRef.current;
    let covered: Passage[] = [];
    let highlight = { quote: "", position: 0, note };
    if (span && root && text) {
      covered = passages.filter((passage) => passage.span && overlaps(passage.span, span));
      highlight = merge(root, text, span, note, covered);
      if (Math.max(highlight.quote.length, highlight.note.length) > MAX_LENGTH) {
        covered = [];
        highlight = merge(root, text, span, note, covered);
      }
    }
    const replaces = covered.map((passage) => passage.highlight.id);

    const temporaryId = -Date.now(); // until it has its own
    change({ kind: "add", highlight: { id: temporaryId, ...highlight }, replaces });
    // Some of the others may still be on their way.
    const sent = attempt(async () => {
      const ids = await Promise.all(
        replaces.map((id) => added.current.get(id) ?? Promise.resolve(id))
      );
      return addHighlight(articleId, highlight, ids.filter((id) => id !== null));
    });
    added.current.set(
      temporaryId,
      sent.then((result) => (result.ok ? result.data.id : null))
    );
    keptLists.forgetSaved();

    const result = await sent;
    if (!result.ok) return result;
    const { id, saved, wasSaved } = result.data;
    const isNewlySaved = saved && !wasSaved;
    if (isNewlySaved) report(articleId, { saved: true });
    const done: Done = {
      kind: "done",
      text: savedText(span ? "Highlighted" : "Note added", result.data),
    };
    // No undo if it took the place of others, which would be gone.
    if (replaces.length === 0) done.undo = () => undoAdd(id, isNewlySaved);
    return { ok: true, data: done };
  };

  const remove = ({ id, ...highlight }: Highlight) =>
    run(async () => {
      change({ kind: "remove", id });
      const result = await removeHighlight(id);
      if (!result.ok) return result;
      const undo = () =>
        run(async () => {
          change({ kind: "add", highlight: { id: -Date.now(), ...highlight }, replaces: [] });
          const result = await addHighlight(articleId, highlight, []);
          return result.ok ? { ok: true, data: null } : result;
        });
      const text = highlight.quote ? "Highlight removed" : "Note removed";
      return { ok: true, data: { kind: "done", text, undo } };
    });

  // For NoteDialog, which shows the errors itself
  const addNote = async (span: Span | null, note: string) => {
    const result = await add(span, note);
    if (result.ok) setStatus(result.data);
    return result;
  };
  const editNote = async (id: number, note: string) => {
    const result = await setNote(id, note);
    if (result.ok) setStatus({ kind: "done", text: "Note saved" });
    return result;
  };

  const copy = (quote: string) =>
    navigator.clipboard.writeText(quote).then(
      () => setStatus({ kind: "done", text: "Copied" }),
      () => setStatus({ kind: "error", text: "Could not copy the text" })
    );

  return {
    notes: current.filter(({ quote }) => !quote),
    passages,
    status,
    setStatus,
    highlight: (span: Span) => run(() => add(span, "")),
    remove,
    addNote,
    editNote,
    copy,
  };
};
