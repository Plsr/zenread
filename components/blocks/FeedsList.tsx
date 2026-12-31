"use client";

import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import Link from "next/link";
import { useEffect, useMemo, useOptimistic, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { loadMore, markAllRead, retryFeed, setSetting, undoMarkAllRead } from "@/actions";
import { firstVisible } from "@/lib/focus";
import { changeRows, keptLists, onReport } from "@/lib/keptLists";
import { mergeRows, withoutHidden } from "@/lib/list";
import type { FeedProblem, FeedsView, Result } from "@/lib/types";
import { Button } from "../ui/button";
import { FormError, useAction } from "../ui/form";
import { ArticleRows, type ListStatus, useNext } from "./ArticleRows";
import { useKeepList, useLists } from "./KeptLists";

type Props = { listId: string; view: FeedsView; status: ListStatus };

const note = "border-b pr-4 pl-7 py-2 text-xs text-muted-foreground";
const noteLink = "ml-1 cursor-pointer font-medium text-foreground underline underline-offset-4";

const Problem = ({ problem }: { problem: FeedProblem }) => {
  const { error, pending, run } = useAction();

  if (problem.kind === "incomplete") {
    return (
      <div className="border-b bg-muted pr-4 pl-7 py-3 text-sm">
        <p className="font-medium">Some new articles are missing</p>
        <p className="text-muted-foreground">{problem.reason}.</p>
      </div>
    );
  }
  const { channelId, reason, lastWorked } = problem;
  return (
    <div className="border-b bg-muted pr-4 pl-7 py-3 text-sm wrap-anywhere">
      <p className="font-medium">This feed is not updating</p>
      <p className="mb-2 text-muted-foreground">
        {reason}. {lastWorked ? `It last worked ${lastWorked}.` : "It has never worked."}
      </p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Button
          variant="outline"
          size="sm"
          pending={pending}
          onClick={() =>
            run(
              () => retryFeed(channelId),
              // This is about to disappear, and the keyboard focus with it.
              () => document.getElementById("feed-title")?.focus()
            )
          }
        >
          {pending ? "Trying…" : "Try again"}
        </Button>
        <p role="status" className="text-muted-foreground">
          {error}
        </p>
      </div>
    </div>
  );
};

// "Show" and "Hide" replace the list, and with it the link that was used.
let toggledHidden = false;

const HiddenArticles = ({ listId, view, status }: Props) => {
  const { old, muted, showCounts, showHidden } = view;
  const hidden = old + muted;

  useEffect(() => {
    if (toggledHidden) firstVisible("toggle-hidden", "unread-only")?.focus();
    if (status !== "loading") toggledHidden = false; // else it is replaced soon
  }, [status]);

  if (hidden === 0 && !showHidden) return null;

  const kinds = [
    { count: old, name: "older" },
    { count: muted, name: "muted" },
  ]
    .filter(({ count }) => count > 0)
    .map(({ count, name }) => (showCounts ? `${count} ${name}` : name));
  const articles = hidden === 1 && showCounts ? "article" : "articles";
  const [text, label, rest] =
    hidden === 0
      ? [`No hidden ${articles}`, "Back", " to the list"]
      : showHidden
        ? [`${kinds.join(" and ")} ${articles} shown`, "Hide", " hidden articles"]
        : [`${kinds.join(" and ")} ${articles} hidden`, "Show", " hidden articles"];

  return (
    <p className={`${note} first-letter:uppercase`}>
      {text}{" "}
      <Link
        id="toggle-hidden"
        href={`/channel/${showHidden ? withoutHidden(listId) : `${listId}-hidden`}`}
        onClick={() => {
          toggledHidden = true;
        }}
        className={noteLink}
      >
        {label}
        <span className="sr-only">{rest}</span>
      </Link>
    </p>
  );
};

// The articles on screen: what the server sent, with further pages and changes.
const useRows = ({ listId, view, status }: Props) => {
  const { page, newest, unreadOnly, showHidden } = view;
  const [shown, setShown] = useState({
    ...page,
    page,
    restart: false,
    isKept: status !== "fresh",
  });
  const { error, pending, run } = useAction();
  const { setMarked, opened } = useLists();
  const focusNext = useRef<number>(undefined);

  // The server sent the list again, for example because an article was read.
  if (shown.page !== page) {
    const keep = unreadOnly && (shown.isKept ? "read" : "all");
    const isNew = shown.restart || shown.scope !== page.scope;
    const rows = isNew ? page : mergeRows(shown, page, keep);
    setShown({ ...rows, scope: page.scope, page, restart: false, isKept: false });
  }

  const { rows, more, scope } = shown;
  const kept = useMemo(
    () => ({ ...view, page: { rows, more, scope } }),
    [view, rows, more, scope]
  );
  useKeepList(listId, pending || status !== "fresh" ? null : kept);

  useEffect(
    () =>
      onReport((id, change) =>
        setShown((shown) => ({ ...shown, rows: changeRows(shown.rows, id, change) }))
      ),
    []
  );

  // "Show more" disappears at the end of the list, so focus moves on. On small
  // screens an open article hides the list: then its "Next" loaded the articles.
  useEffect(() => {
    if (focusNext.current === undefined) return;
    const row = document.getElementById(`item-${focusNext.current}`);
    if (firstVisible(row)) row?.focus();
    else row?.click();
    focusNext.current = undefined;
  }, [rows]);

  // For actions that change articles beyond the first page, which is all that the
  // server sends again.
  const runAndRestart = <T,>(action: () => Promise<Result<T>>, onSuccess: (data: T) => void) => {
    const setRestart = (restart: boolean) => setShown((shown) => ({ ...shown, restart }));
    keptLists.forgetRelated(newest);
    setRestart(true);
    run(async () => {
      const result = await action();
      if (!result.ok) setRestart(false);
      return result;
    }, onSuccess);
  };

  const markAll = (openId: number) => {
    const before = [...opened].filter((id) => id !== openId);
    runAndRestart(
      () => markAllRead(newest, showHidden),
      (marked) => {
        if (marked === null) return; // an earlier one can still be undone
        before.forEach((id) => opened.delete(id));
        setMarked(marked);
      }
    );
  };

  const undoMarkAll = (marked: number) =>
    runAndRestart(
      () => undoMarkAllRead(marked, [...opened]),
      () => {
        document.getElementById("mark-all-read")?.focus(); // its button disappears
        setMarked(null);
      }
    );

  const showMore = () => {
    const last = rows.at(-1);
    if (!last) return;
    run(
      () => loadMore(listId, { id: last.id, sort: last.sort }, unreadOnly),
      (loaded) =>
        setShown((shown) => {
          // Changed meanwhile: these rows may not follow its last one any more.
          if (shown.scope !== scope || shown.rows.at(-1)?.id !== last.id) return shown;
          const ids = new Set(shown.rows.map((row) => row.id));
          const added = loaded.rows.filter((row) => !ids.has(row.id));
          focusNext.current = added[0]?.id;
          return { ...shown, rows: [...shown.rows, ...added], more: loaded.more };
        })
    );
  };

  return { rows, more, error, pending, run, markAll, undoMarkAll, showMore };
};

const UnreadOnly = ({
  unreadOnly,
  pending,
  run,
}: Pick<FeedsView, "unreadOnly"> & Pick<ReturnType<typeof useRows>, "pending" | "run">) => {
  const [checked, setChecked] = useOptimistic(unreadOnly);
  return (
    <label className="flex h-9 cursor-pointer items-center gap-2 rounded-md px-2 text-xs font-medium hover:bg-accent">
      <Switch
        id="unread-only"
        checked={checked}
        aria-busy={pending}
        onCheckedChange={(checked) =>
          run(() => {
            keptLists.forgetAll();
            setChecked(checked);
            return setSetting("unreadOnly", checked);
          })
        }
        className="flex h-5 w-8 shrink-0 cursor-pointer items-center rounded-full border border-input px-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 data-checked:border-mark data-checked:bg-mark"
      >
        <SwitchThumb className="size-3.5 rounded-full bg-input data-checked:translate-x-3 data-checked:bg-background motion-safe:transition-[translate]" />
      </Switch>
      Unread only
    </label>
  );
};

export const FeedsList = (props: Props) => {
  const { listId, view, status } = props;
  const { title, hasUnread, unreadOnly, emptyMessage, problem } = view;
  const { rows, more, error, pending, run, markAll, undoMarkAll, showMore } = useRows(props);
  const { marked } = useLists();
  // With "Unread only", an article read before a reload is not in the list: go on
  // with the first unread one.
  const next = useNext(
    rows.map(({ id }) => id),
    unreadOnly ? 0 : undefined
  );

  return (
    <>
      <div className="border-b pr-4 pl-7 pt-3 pb-1">
        <h2
          id="feed-title"
          tabIndex={-1}
          title={title}
          className="truncate font-serif text-lg font-semibold"
        >
          <bdi>{title}</bdi>
        </h2>
        <div className="-mx-2 flex justify-between">
          <UnreadOnly unreadOnly={unreadOnly} pending={pending} run={run} />
          <Button
            id="mark-all-read"
            variant="ghost"
            size="sm"
            className="px-2 text-xs aria-disabled:cursor-default aria-disabled:hover:bg-transparent"
            pending={pending || !hasUnread}
            onClick={() => markAll(next.openId)}
          >
            Mark all as read
          </Button>
        </div>
      </div>
      <div role="status">
        {marked !== null && (
          <p className={note}>
            Articles marked as read{" "}
            <button
              type="button"
              aria-disabled={pending}
              onClick={() => undoMarkAll(marked)}
              className={`${noteLink} aria-disabled:cursor-default aria-disabled:opacity-50`}
            >
              Undo
            </button>
          </p>
        )}
      </div>
      <HiddenArticles {...props} />
      {error && (
        <div className="pr-4 pl-7 py-2">
          <FormError>{error}</FormError>
        </div>
      )}
      {/* Where the open article hides the list, its "Next" may have failed. */}
      {error &&
        next.openId > 0 &&
        createPortal(
          <div className="absolute inset-x-0 bottom-full border-t bg-background px-4 py-2 lg:hidden">
            <FormError>{error}</FormError>
          </div>,
          document.getElementById("article-bar") ?? document.body
        )}
      {problem && <Problem problem={problem} />}
      {rows.length === 0 && emptyMessage && (
        <p className="py-4 pr-4 pl-7 text-sm text-muted-foreground">{emptyMessage}</p>
      )}
      <ArticleRows listId={listId} status={status} rows={rows} next={next}>
        {more && (
          <li className="p-3">
            <Button
              id="show-more"
              data-next={next.atEnd || undefined}
              variant="outline"
              size="sm"
              className="w-full"
              // The page about to replace this list would not have the new rows.
              pending={pending || status === "loading"}
              onClick={showMore}
            >
              {pending ? "Loading…" : "Show more"}
            </Button>
          </li>
        )}
      </ArticleRows>
    </>
  );
};
