"use server";

import { isAPIError } from "better-auth/api";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect, RedirectType, unstable_rethrow } from "next/navigation";
import { UserError } from "@/lib/errors";
import { isId } from "@/lib/highlightInput";
import { parseList } from "@/lib/list";
import type { Highlight, Newest, Result } from "@/lib/types";
import * as account from "@/server/account";
import * as articles from "@/server/articles";
import { auth, EMAIL_COOKIE, requireUser, sendCode } from "@/server/auth";
import * as channels from "@/server/channels";
import * as highlights from "@/server/highlights";
import * as mutes from "@/server/mutes";

const FAILED = "That did not work. Try again";

// The one place where errors become something to show. Bugs and outages go into the
// log, and the user reads that it failed.
const toResult = async <T,>(run: () => Promise<T>): Promise<Result<T>> => {
  try {
    return { ok: true, data: await run() };
  } catch (error) {
    unstable_rethrow(error); // redirects
    if (error instanceof UserError) return { ok: false, error: error.message };
    console.error("Action failed", error);
    return { ok: false, error: FAILED };
  }
};

// An action that changes nothing on the page. The first argument of `run` is the
// signed-in user, the others come from the browser: check what the types promise.
const quietAction =
  <Args extends unknown[], T>(run: (userId: string, ...args: Args) => Promise<T>) =>
  async (...args: Args) => {
    const user = await requireUser();
    return toResult(() => run(user.id, ...args));
  };

const action = <Args extends unknown[], T>(run: (userId: string, ...args: Args) => Promise<T>) =>
  quietAction(async (userId: string, ...args: Args) => {
    try {
      return await run(userId, ...args);
    } finally {
      revalidatePath("/", "layout"); // clears the browser's copy, also before a redirect
    }
  });

const field = (formData: FormData, name: string) => {
  const value = formData.get(name);
  // Postgres raises an error for NUL characters.
  return typeof value === "string" ? value.replaceAll("\0", "").trim() : "";
};

export const addChannel = action((userId, formData: FormData) =>
  channels.addChannel(userId, field(formData, "feedUrl"))
);

export const importOpml = action(async (userId, formData: FormData) => {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) throw new UserError("Choose an OPML file");
  return channels.importOpml(userId, Buffer.from(await file.arrayBuffer()));
});

export const refreshFeeds = action(channels.refreshAll);

export const retryFeed = action(channels.retryFeed);

export const renameChannel = action((userId, id: number, formData: FormData) =>
  channels.renameChannel(userId, id, field(formData, "name"))
);

export const removeChannel = action(async (userId, id: number, isOpen: boolean) => {
  await channels.removeChannel(userId, id);
  // Replaces the history entry: going back to a removed feed is a dead end.
  if (isOpen) redirect("/channel", RedirectType.replace);
});

// The field "folder" is the id of a folder, "new" for one called "name", or empty
// for none.
export const moveChannel = action((userId, id: number, formData: FormData) => {
  const folder = field(formData, "folder");
  if (folder === "new") {
    return channels.moveChannel(userId, id, { kind: "new", name: field(formData, "name") });
  }
  const folderId = Number(folder);
  return channels.moveChannel(userId, id, folderId ? { kind: "folder", id: folderId } : { kind: "none" });
});

export const setDisplay = action((userId, id: number, formData: FormData) =>
  channels.setDisplay(userId, id, {
    inAll: formData.has("inAll"),
    days: field(formData, "days"),
  })
);

export const renameFolder = action((userId, id: number, formData: FormData) =>
  channels.renameFolder(userId, id, field(formData, "name"))
);

export const removeFolder = action(async (userId, id: number, isOpen: boolean) => {
  await channels.removeFolder(userId, id);
  if (isOpen) redirect("/channel/all", RedirectType.replace);
});

export const setFolderCollapsed = quietAction(channels.setFolderCollapsed);

// Called by the opened article, not by its page: a GET must not change anything,
// since links are prefetched and feed images can point at our URLs.
export const markRead = action((userId, itemId: number) =>
  articles.setRead(userId, itemId, true)
);

// Back to the list, because an open article counts as read. Pass null as the list
// if the article is not open.
export const markUnread = action(async (userId, listId: string | null, itemId: number) => {
  await articles.setRead(userId, itemId, false);
  if (listId === null) return;
  redirect(`/channel/${parseList(listId) ? listId : ""}`, RedirectType.replace);
});

// After "confirm", nothing changed yet: ask the user and call again with
// `confirmed`, which leaves the article.
export const saveArticle = action(
  async (userId, itemId: number, change: { saved: boolean; confirmed: boolean }) => {
    const outcome = await articles.saveArticle(userId, itemId, change);
    if (change.confirmed) redirect("/channel/saved", RedirectType.replace);
    return outcome;
  }
);

// `replaces` are highlights that this one covers.
export const addHighlight = action(
  (userId, itemId: number, highlight: Omit<Highlight, "id">, replaces: number[]) =>
    highlights.addHighlight(userId, itemId, highlight, replaces.filter(isId))
);

export const setNote = action(highlights.setNote);

export const removeHighlight = action(async (userId, id: number) => {
  await highlights.removeHighlight(userId, id);
});

// Returns what to pass to undoMarkAllRead, null if nothing was unread.
export const markAllRead = action((userId, newest: Newest, showHidden: boolean) =>
  articles.markAllRead(userId, newest, showHidden)
);

export const undoMarkAllRead = action(articles.undoMarkAllRead);

export const loadMore = quietAction(articles.getMoreRows);

export const setSetting = action(account.setSetting);

// The field "feed" is the id of a subscription, or empty for all feeds.
export const mute = action((userId, formData: FormData) =>
  mutes.addMute(userId, field(formData, "word"), Number(field(formData, "feed")) || null)
);

export const unmute = action(mutes.removeMute);

export const createAppPassword = action(async (userId, formData: FormData) => {
  const name = field(formData, "name");
  return { name, password: await account.addAppPassword(userId, name) };
});

export const deleteAppPassword = action(account.removeAppPassword);

export const signOut = async () => {
  await auth.signOut({ headers: await headers() });
  redirect("/login");
};



export const sendOtp = async (formData: FormData) =>
  toResult(async () => {
    const address = await sendCode(field(formData, "email"));
    (await cookies()).set(EMAIL_COOKIE, address, { httpOnly: true });
    redirect("/verify-otp");
  });

// Signs in, creating the user if new.
export const verifyOtp = async (email: string, otp: string) =>
  toResult(async () => {
    try {
      await auth.signInEmailOTP({ body: { email, otp } });
    } catch (error) {
      if (!isAPIError(error)) throw error; // the database, not the code
      throw new UserError("That code didn’t work. Check it or request a new one.");
    }
    (await cookies()).delete(EMAIL_COOKIE);
    redirect("/channel");
  });
