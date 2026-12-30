"use client";

import Link from "next/link";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import { unstable_rethrow } from "next/navigation";
import {
  useEffect,
  useMemo,
  useOptimistic,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import { createPortal } from "react-dom";
import { loadMore, markAllRead, setUnreadOnly, undoMarkAllRead } from "@/actions";
import { focusFirst } from "@/lib/focus";
import { onReport } from "@/lib/itemChange";
import { keptLists } from "@/lib/keptLists";
import { mergeRows, withoutHidden } from "@/lib/list";
import { type MarkedAll, markedAll } from "@/lib/markedAll";
import type { ListDetails } from "@/lib/types";
import { Button } from "../ui/button";
import { EntryActions } from "./EntryActions";
import { ArticleDate } from "./feed";
import { useKeepList, useListsVersion } from "./KeptLists";
import type { ListStatus } from "./ListPane";
import { ListRows } from "./ListRows";
import { useNext } from "./useNext";

type Props = Omit<ListDetails, "problem" | "leftOut"> & {
  listId: string;
  details: ListDetails; // all of it, to keep for the next visit
  status: ListStatus;
  notice?: React.ReactNode; // above the articles
};

// "Show" and "Hide" replace the list, and with it the link that was used.
let toggledHidden = false;

const headerButton =
  "px-2 text-xs aria-disabled:cursor-default aria-disabled:opacity-50 aria-disabled:hover:bg-transparent";

export const ItemsList = (props: Props) => {
  const { listId, details, status, title, page, newest, hasUnread, unreadOnly } = props;
  const { old, muted, showCounts, showHidden, emptyMessage, notice } = props;
  const hidden = old + muted;
  const [shown, setShown] = useState({
    ...page,
    page,
    restart: false,
    isKept: status !== "fresh",
  });
  // With "Unread only", an article read before a reload is not in the list: go on
  // with the first unread one.
  const { openId, nextId, atEnd } = useNext(
    shown.rows.map(({ id }) => id),
    unreadOnly ? 0 : undefined
  );
  const [pending, startTransition] = useTransition();
  const [{ error, during }, setFailure] = useState({ error: "", during: 0 });
  const setError = (error: string) => setFailure({ error, during: openId });
  const [switchedOn, setSwitchedOn] = useOptimistic(unreadOnly);
  const focusNext = useRef<number>(undefined);
  const version = useListsVersion();
  const list = withoutHidden(listId);
  const last = useSyncExternalStore(markedAll.subscribe, markedAll.get, () => undefined);
  const undo = last?.list === list && last.version === version ? last : undefined;

  // The server sent the list again, for example because an article was read.
  if (shown.page !== page) {
    const restart = shown.restart || shown.scope !== page.scope;
    setShown({
      ...(restart ? page : mergeRows(shown, page, unreadOnly && (shown.isKept ? "read" : "all"))),
      scope: page.scope,
      page,
      restart: false,
      isKept: false,
    });
  }

  const { rows, more, scope } = shown;
  const content = useMemo(
    () => ({ details: { ...details, page: { rows, more, scope } } }),
    [details, rows, more, scope]
  );
  useKeepList(listId, pending || status !== "fresh" ? null : content);

  useEffect(
    () =>
      onReport((id, change) =>
        setShown((shown) => ({
          ...shown,
          rows: shown.rows.map((row) => (row.id === id ? { ...row, ...change } : row)),
        }))
      ),
    []
  );

  useEffect(() => {
    if (openId) markedAll.opened.add(openId);
  }, [openId]);

  // The undo is offered until the reader opens another list.
  useEffect(() => {
    if (markedAll.get() && markedAll.get()?.list !== list) markedAll.set(undefined);
  }, [list]);

  // "Show more" disappears at the end of the list, so focus moves on. On small
  // screens an open article hides the list: then its "Next" loaded the articles.
  useEffect(() => {
    if (focusNext.current === undefined) return;
    const row = document.getElementById(`item-${focusNext.current}`);
    if (row?.getClientRects().length) row.focus();
    else row?.click();
    focusNext.current = undefined;
  }, [shown.rows]);

  useEffect(() => {
    if (toggledHidden) focusFirst("toggle-hidden", "unread-only");
    if (status !== "loading") toggledHidden = false; // else it is replaced soon
  }, [status]);

  // The action may return an error message.
  const run = (action: () => Promise<string | void>) => {
    if (pending) return;
    setError("");
    startTransition(async () => {
      try {
        setError((await action()) ?? "");
      } catch (error) {
        unstable_rethrow(error); // the redirect to sign in
        setError("That did not work. Try again");
      }
    });
  };

  // For actions that change articles beyond the first page, which is all that the
  // server sends again.
  const runAndRestart = (feeds: typeof newest, action: () => Promise<string | void>) =>
    run(async () => {
      keptLists.forgetRelated(feeds);
      setShown((shown) => ({ ...shown, restart: true }));
      let failed = true;
      try {
        const message = await action();
        failed = Boolean(message);
        return message;
      } finally {
        if (failed) setShown((shown) => ({ ...shown, restart: false }));
      }
    });

  const markAll = () =>
    runAndRestart(newest, async () => {
      const before = [...markedAll.opened].filter((id) => id !== openId);
      const result = await markAllRead(newest, showHidden);
      if ("error" in result) return result.error;
      const { marked } = result;
      if (marked === null) return; // an earlier one can still be undone
      before.forEach((id) => markedAll.opened.delete(id));
      markedAll.set({ version, list, marked, newest });
    });

  const undoMarkAll = ({ marked, newest }: MarkedAll) =>
    runAndRestart(newest, async () => {
      await undoMarkAllRead(marked, [...markedAll.opened]);
      // Its button disappears.
      document.getElementById("mark-all-read")?.focus();
      markedAll.set(undefined);
    });

  const showMore = () =>
    run(async () => {
      const { id, sort } = shown.rows[shown.rows.length - 1];
      const result = await loadMore(listId, { id, sort }, unreadOnly);
      if ("error" in result) return result.error;
      const { rows, more } = result;
      startTransition(() =>
        setShown((current) => {
          // Changed meanwhile: these rows may not follow its last one any more.
          if (current.scope !== shown.scope || current.rows.at(-1)?.id !== id) {
            return current;
          }
          const ids = new Set(current.rows.map((row) => row.id));
          const added = rows.filter((row) => !ids.has(row.id));
          focusNext.current = added[0]?.id;
          return { ...current, rows: [...current.rows, ...added], more };
        })
      );
    });

  return (
    <>
      <div className="border-b pr-4 pl-7 pt-3 pb-1">
        <h2
          // RetryFeed moves focus here once the feed works again.
          id="feed-title"
          tabIndex={-1}
          title={title}
          className="truncate font-serif text-lg font-semibold"
        >
          <bdi>{title}</bdi>
        </h2>
        <div className="-mx-2 flex justify-between">
          <label className="flex h-9 cursor-pointer items-center gap-2 rounded-md px-2 text-xs font-medium hover:bg-accent">
            <Switch
              id="unread-only"
              checked={switchedOn}
              aria-busy={pending}
              onCheckedChange={(checked) =>
                run(() => {
                  keptLists.forgetAll();
                  setSwitchedOn(checked);
                  return setUnreadOnly(checked);
                })
              }
              className="flex h-5 w-8 shrink-0 cursor-pointer items-center rounded-full border border-input px-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 data-checked:border-mark data-checked:bg-mark"
            >
              <SwitchThumb className="size-3.5 rounded-full bg-input data-checked:translate-x-3 data-checked:bg-background motion-safe:transition-[translate]" />
            </Switch>
            Unread only
          </label>
          <Button
            id="mark-all-read"
            variant="ghost"
            size="sm"
            className={headerButton}
            aria-disabled={pending || !hasUnread}
            onClick={() => hasUnread && markAll()}
          >
            Mark all as read
          </Button>
        </div>
      </div>
      <div role="status">
        {undo && (
          <p className="border-b pr-4 pl-7 py-2 text-xs text-muted-foreground">
            Articles marked as read{" "}
            <button
              type="button"
              aria-disabled={pending}
              onClick={() => undoMarkAll(undo)}
              className="ml-1 cursor-pointer font-medium text-foreground underline underline-offset-4 aria-disabled:cursor-default aria-disabled:opacity-50"
            >
              Undo
            </button>
          </p>
        )}
      </div>
      {(hidden > 0 || showHidden) && (
        <p className="border-b pr-4 pl-7 py-2 text-xs text-muted-foreground first-letter:uppercase">
          {[
            old && (showCounts ? `${old} older` : "older"),
            muted && (showCounts ? `${muted} muted` : "muted"),
          ]
            .filter(Boolean)
            .join(" and ") || "No hidden"}{" "}
          {hidden === 1 && showCounts ? "article" : "articles"}{" "}
          {hidden > 0 && (showHidden ? "shown" : "hidden")}{" "}
          <Link
            id="toggle-hidden"
            href={`/channel/${showHidden ? withoutHidden(listId) : `${listId}-hidden`}`}
            onClick={() => {
              toggledHidden = true;
            }}
            className="ml-1 font-medium text-foreground underline underline-offset-4"
          >
            {!showHidden ? "Show" : hidden ? "Hide" : "Back"}
            <span className="sr-only">
              {showHidden && !hidden ? " to the list" : " hidden articles"}
            </span>
          </Link>
        </p>
      )}
      {error && (
        <p role="alert" className="pr-4 pl-7 py-2 text-sm text-destructive">
          {error}
        </p>
      )}
      {/* Where the open article hides the list, its "Next" may have failed. */}
      {error &&
        during > 0 &&
        during === openId &&
        createPortal(
          <p
            role="alert"
            className="absolute inset-x-0 bottom-full border-t bg-background px-4 py-2 text-sm text-destructive lg:hidden"
          >
            {error}
          </p>,
          document.getElementById("article-bar") ?? document.body
        )}
      {notice}
      {shown.rows.length === 0 && emptyMessage && (
        <p className="py-4 pr-4 pl-7 text-sm text-muted-foreground">{emptyMessage}</p>
      )}
      <ListRows listId={listId} status={status}>
        {shown.rows.map(({ id, read, saved, title, feedName, date, excerpt }) => (
          <li
            key={id}
            className="hover:bg-accent/50 has-[[aria-current]]:bg-accent/80 has-[[aria-current]]:shadow-[inset_3px_0_hsl(var(--mark))]"
          >
            <Link
              id={`item-${id}`}
              href={`/channel/${listId}/${id}`}
              aria-current={openId === id ? "page" : undefined}
              data-next={nextId === id || undefined}
              data-read={read || undefined}
              className="relative block pr-4 pl-7 py-3 wrap-anywhere -outline-offset-2"
            >
              {!read && (
                <>
                  <span
                    aria-hidden
                    className="absolute top-[1.3125rem] left-3 size-1.5 rounded-full bg-mark/75"
                  />
                  <span className="sr-only">Unread</span>
                </>
              )}
              <h3
                dir="auto"
                className={`mb-1 font-serif leading-snug ${
                  !read
                    ? "font-semibold"
                    : openId === id
                      ? "font-medium"
                      : "text-foreground/70"
                }`}
              >
                {title}
              </h3>
              <div className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                {feedName && <bdi>{feedName}</bdi>}
                <ArticleDate date={date} />
              </div>
              {excerpt && (
                <p dir="auto" className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">
                  {excerpt}
                </p>
              )}
            </Link>
            {openId === id && <EntryActions list={listId} itemId={id} saved={saved} />}
          </li>
        ))}
        {shown.more && (
          <li className="p-3">
            <Button
              id="show-more"
              data-next={atEnd || undefined}
              variant="outline"
              size="sm"
              className="w-full aria-disabled:opacity-50"
              // The page about to replace this list would not have the new rows.
              aria-disabled={pending || status === "loading"}
              onClick={() => status !== "loading" && showMore()}
            >
              {pending ? "Loading…" : "Show more"}
            </Button>
          </li>
        )}
      </ListRows>
    </>
  );
};
