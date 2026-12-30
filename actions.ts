"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect, RedirectType } from "next/navigation";
import { addChannel as addChannelService } from "@/data/services/actions/addChannel.service";
import { addHighlight as addHighlightService } from "@/data/services/actions/addHighlight.service";
import { createAppPassword as createAppPasswordService } from "@/data/services/actions/createAppPassword.service";
import { deleteAppPassword as deleteAppPasswordService } from "@/data/services/actions/deleteAppPassword.service";
import { importOpml as importOpmlService } from "@/data/services/actions/importOpml.service";
import { loadMore as loadMoreService } from "@/data/services/actions/loadMore.service";
import { markAllRead as markAllReadService } from "@/data/services/actions/markAllRead.service";
import { markRead as markReadService } from "@/data/services/actions/markRead.service";
import { markUnread as markUnreadService } from "@/data/services/actions/markUnread.service";
import { moveChannel as moveChannelService } from "@/data/services/actions/moveChannel.service";
import { mute as muteService } from "@/data/services/actions/mute.service";
import { refreshFeeds as refreshFeedsService } from "@/data/services/actions/refreshFeeds.service";
import { removeChannel as removeChannelService } from "@/data/services/actions/removeChannel.service";
import { removeHighlight as removeHighlightService } from "@/data/services/actions/removeHighlight.service";
import { removeFolder as removeFolderService } from "@/data/services/actions/removeFolder.service";
import { renameChannel as renameChannelService } from "@/data/services/actions/renameChannel.service";
import { renameFolder as renameFolderService } from "@/data/services/actions/renameFolder.service";
import { retryFeed as retryFeedService } from "@/data/services/actions/retryFeed.service";
import { saveArticle as saveArticleService } from "@/data/services/actions/saveArticle.service";
import { sendOtp as sendOtpService } from "@/data/services/actions/sendOtp.service";
import { setDisplay as setDisplayService } from "@/data/services/actions/setDisplay.service";
import { setFolderCollapsed as setFolderCollapsedService } from "@/data/services/actions/setFolderCollapsed.service";
import { setNote as setNoteService } from "@/data/services/actions/setNote.service";
import { setShortcuts as setShortcutsService } from "@/data/services/actions/setShortcuts.service";
import { setShowCounts as setShowCountsService } from "@/data/services/actions/setShowCounts.service";
import { setUnreadOnly as setUnreadOnlyService } from "@/data/services/actions/setUnreadOnly.service";
import { signOut as signOutService } from "@/data/services/actions/signOut.service";
import { undoMarkAllRead as undoMarkAllReadService } from "@/data/services/actions/undoMarkAllRead.service";
import { unmute as unmuteService } from "@/data/services/actions/unmute.service";
import { verifyOtp as verifyOtpService } from "@/data/services/actions/verifyOtp.service";
import { parseList } from "@/lib/list";
import type { FeedLink, ImportResult } from "@/lib/types";
import { COOKIE_NAME } from "@/lib/util/constants";
import { mutedErrors } from "@/lib/util/mutedErrors";

type AddChannelState = {
  status: string;
  message: string;
  feedUrl: string;
  channelId?: number;
  feeds?: FeedLink[]; // to choose from
  site?: string; // the address that listed them
};

export const addChannel = async (
  prevState: AddChannelState,
  formData: FormData
): Promise<AddChannelState> => {
  const feedUrl = String(formData.get("feedUrl") ?? "").trim();
  const { data, error } = await addChannelService(feedUrl);

  if (error !== undefined) {
    if (error === "unauthenticated") redirect("/login");

    const messages: Record<string, string> = {
      "invalid-address": "Enter a web address, such as example.com",
      "no-feed":
        "No feed found at this address. If you know the feed’s own address, paste that instead.",
      "too-many-added": "You are adding feeds very fast. Try again in an hour",
      "account-full": "You have reached the limit of 200 feeds",
      failed: "Could not save the feed",
    };
    // The URL and any choice go back with every error so the form can keep them.
    const { feeds, site } = prevState;
    return {
      status: "error",
      message: messages[error] ?? error, // else it says why the feed did not load
      feedUrl,
      ...(feeds?.some((feed) => feed.url === feedUrl) && { feeds, site }),
    };
  }
  if ("choices" in data) {
    return {
      status: "choose",
      message: "",
      feedUrl,
      feeds: data.choices,
      site: feedUrl,
    };
  }

  revalidatePath("/", "layout");
  return {
    status: "success",
    message: "",
    feedUrl: "",
    channelId: data.channelId,
  };
};

export type ImportState = { error: string; result?: ImportResult };

export const importOpml = async (
  _prevState: ImportState,
  formData: FormData
): Promise<ImportState> => {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choose an OPML file" };
  }

  const { data, error } = await importOpmlService(
    Buffer.from(await file.arrayBuffer())
  );
  if (error === "unauthenticated") redirect("/login");

  revalidatePath("/", "layout"); // even after an error, some feeds may be added
  if (error !== undefined) {
    const messages: Record<string, string> = {
      "too-many-imports": "You have imported 10 files today. Try again tomorrow",
      failed: "Could not save every feed. Import the file again to add the rest",
    };
    return { error: messages[error] ?? error }; // else it says why the file cannot be read
  }
  return { error: "", result: data };
};

export const refreshFeeds = async () => {
  const { error } = await refreshFeedsService();
  if (error) redirect("/login");

  revalidatePath("/", "layout");
};

// Returns what to tell the user, empty if the feed works again.
export const retryFeed = async (channelId: number) => {
  const { error } = await retryFeedService(channelId);
  if (error === "unauthenticated") redirect("/login");

  revalidatePath("/", "layout");
  return error
    ? {
        "too-soon": "Tried less than a minute ago. Please wait a moment.",
        "still-failing": "Tried just now, still not working.",
        "still-loading": "This takes longer than usual. Reload the page in a minute.",
      }[error]
    : "";
};

const nameMessages = {
  "name-missing": "Enter a name",
  "name-too-long": "Use at most 200 characters",
};

export const renameChannel = async (
  id: number,
  _prevState: unknown,
  formData: FormData
) => {
  const name = String(formData.get("name") ?? "").trim();
  const { error } = await renameChannelService(id, name);
  if (error === "unauthenticated") redirect("/login");

  if (error) {
    const message = {
      ...nameMessages,
      failed: "Could not rename the feed",
    }[error];
    // The name goes back with every error so the form can keep it.
    return { status: "error", message, name };
  }

  revalidatePath("/", "layout");
  return { status: "success", message: "", name };
};

export const removeChannel = async (id: number, isOpen: boolean) => {
  const { error } = await removeChannelService(id);
  if (error === "unauthenticated") redirect("/login");
  if (error) return "Could not remove the feed";

  revalidatePath("/", "layout");
  // Replaces the history entry: going back to a removed feed is a dead end.
  if (isOpen) {
    redirect("/channel", RedirectType.replace);
  }
  return "";
};

// Called by the opened article, not by its page: a GET must not change
// anything, since links are prefetched and feed images can point at our URLs.
export const markRead = async (itemId: number) => {
  const { error } = await markReadService(itemId);
  if (error) redirect("/login");

  revalidatePath("/", "layout");
};

// Back to the list, because an open article counts as read. Pass null as the
// list if the article is not open.
export const markUnread = async (listId: string | null, itemId: number) => {
  const { error } = await markUnreadService(itemId);
  if (error) redirect("/login");

  revalidatePath("/", "layout");
  if (listId === null) return;
  redirect(`/channel/${parseList(listId) ? listId : ""}`, RedirectType.replace);
};

// Returns an error message, if any. With confirm, nothing changed yet: ask the user and call again
// with confirmed, which leaves the article.
export const saveArticle = async (
  itemId: number,
  saved: boolean,
  confirmed = false
): Promise<{ error: string; confirm?: boolean }> => {
  const { error } = await saveArticleService(itemId, saved, confirmed);
  switch (error) {
    case "unauthenticated":
      redirect("/login");
    case "confirmation-needed":
      return { error: "", confirm: true };
    case "article-not-found":
      return { error: "This article is no longer available" };
    case "no-room":
      return {
        error:
          "Your saved articles have reached the limit of 100 MB. Remove some of them first",
      };
    case "failed":
      return {
        error: saved ? "Could not save the article" : "Could not remove the article",
      };
  }

  revalidatePath("/", "layout");
  if (confirmed) {
    redirect("/channel/saved", RedirectType.replace);
  }
  return { error: "" };
};

const highlightMessages = {
  "article-not-found": "This article is no longer available",
  "highlight-not-found": "This highlight no longer exists",
  empty: "There is nothing to keep",
  "quote-too-long": "Select a shorter passage, at most 10,000 characters",
  "note-too-long": "Use at most 10,000 characters",
  "no-room": "There is no room for more highlights and notes. Remove some of them first",
  failed: "That did not work. Try again",
};

// An empty quote is for a note on the whole article. Highlights in `replaces` are
// covered by this one. `saved` says whether the article is saved now, and
// `wasSaved` whether it was before.
export const addHighlight = async (
  itemId: number,
  highlight: { quote: string; position: number; note: string },
  replaces: number[] = []
) => {
  const { data, error } = await addHighlightService(itemId, highlight, replaces);
  if (error === "unauthenticated") redirect("/login");
  if (error) return { error: highlightMessages[error] };

  revalidatePath("/", "layout");
  return { error: "", ...data };
};

// Returns an error message, if any.
export const setNote = async (id: number, note: string) => {
  const { error } = await setNoteService(id, note);
  if (error === "unauthenticated") redirect("/login");
  if (error) return highlightMessages[error];

  revalidatePath("/", "layout");
  return "";
};

// Returns an error message, if any.
export const removeHighlight = async (id: number) => {
  const { error } = await removeHighlightService(id);
  if (error === "unauthenticated") redirect("/login");
  if (error) return highlightMessages[error];

  revalidatePath("/", "layout");
  return "";
};

// Returns an error message, or what to pass to undoMarkAllRead, null if nothing
// was unread.
export const markAllRead = async (
  newest: [number, number][],
  showHidden: boolean
) => {
  const { data, error } = await markAllReadService(newest, showHidden);
  if (error === "unauthenticated") redirect("/login");
  if (error) return { error: mutedErrors[error] };

  revalidatePath("/", "layout");
  return data;
};

// Articles opened since they were all marked stay read.
export const undoMarkAllRead = async (marked: number, openedSince: number[]) => {
  const { error } = await undoMarkAllReadService(marked, openedSince);
  if (error) redirect("/login");

  revalidatePath("/", "layout");
};

// Changes nothing, so there is nothing to revalidate.
export const loadMore = async (
  listId: string,
  after: { id: number; sort: number },
  unreadOnly: boolean
) => {
  const { data, error } = await loadMoreService(listId, after, unreadOnly);
  switch (error) {
    case "unauthenticated":
      redirect("/login");
    case "list-not-found":
      return { error: "This list does not exist any more" };
    case "too-many-pages":
      return { error: "You are loading articles very fast. Try again in an hour" };
  }
  if (error) return { error: mutedErrors[error] };
  return data;
};

export const setUnreadOnly = async (unreadOnly: boolean) => {
  const { error } = await setUnreadOnlyService(unreadOnly);
  if (error) redirect("/login");

  revalidatePath("/", "layout");
};

// The field "folder" is the id of a folder, "new" for one called "name", or
// empty for none. Returns an error message, if any.
export const moveChannel = async (id: number, formData: FormData) => {
  const folder = String(formData.get("folder") ?? "");
  const newFolder = String(formData.get("name") ?? "").trim();

  const { error } = await moveChannelService(
    id,
    folder === "new" ? { newFolder } : Number(folder) || null
  );
  if (error === "unauthenticated") redirect("/login");
  if (error) {
    return {
      ...nameMessages,
      "too-many-moves": "You are moving feeds very fast. Try again in an hour",
      "not-found": "That feed or folder no longer exists",
      failed: "Could not move the feed",
    }[error];
  }

  revalidatePath("/", "layout");
  return "";
};

// Returns an error message, if any.
export const setDisplay = async (id: number, formData: FormData) => {
  const { error } = await setDisplayService(
    id,
    formData.has("inAll"),
    String(formData.get("days") ?? "").trim()
  );
  if (error === "unauthenticated") redirect("/login");
  if (error) {
    return {
      "invalid-days": "Enter a number of days from 1 to 9999, or leave it empty",
      failed: "Could not save the settings",
    }[error];
  }

  revalidatePath("/", "layout");
  return "";
};

export const renameFolder = async (
  id: number,
  _prevState: unknown,
  formData: FormData
) => {
  const name = String(formData.get("name") ?? "").trim();
  const { error } = await renameFolderService(id, name);
  if (error === "unauthenticated") redirect("/login");

  if (error) {
    const message = {
      ...nameMessages,
      "name-taken": "You already have a folder with this name",
      failed: "Could not rename the folder",
    }[error];
    return { status: "error", message, name };
  }

  revalidatePath("/", "layout");
  return { status: "success", message: "", name };
};

export const removeFolder = async (id: number, isOpen: boolean) => {
  const { error } = await removeFolderService(id);
  if (error === "unauthenticated") redirect("/login");
  if (error) return "Could not delete the folder";

  revalidatePath("/", "layout");
  if (isOpen) redirect("/channel/all", RedirectType.replace);
  return "";
};

// Nothing to revalidate: the browser already shows it.
export const setFolderCollapsed = async (id: number, collapsed: boolean) => {
  const { error } = await setFolderCollapsedService(id, collapsed);
  if (error) redirect("/login");
};

export const setShortcuts = async (shortcuts: boolean) => {
  const { error } = await setShortcutsService(shortcuts);
  if (error) redirect("/login");

  revalidatePath("/", "layout");
};

export const setShowCounts = async (show: boolean) => {
  const { error } = await setShowCountsService(show);
  if (error) redirect("/login");

  revalidatePath("/", "layout");
};

// The field "feed" is the id of a subscription, or empty for all feeds. Returns
// an error message, if any.
export const mute = async (formData: FormData) => {
  const { error } = await muteService(
    String(formData.get("word") ?? ""),
    Number(formData.get("feed")) || null
  );
  if (error === "unauthenticated") redirect("/login");
  if (error) {
    return {
      "word-too-long": "Enter at most 100 characters",
      "no-word": "Enter a word with letters or digits",
      "not-followed": "You no longer follow this feed",
      "too-many": "You can mute at most 50 words. Remove one first",
      "too-long": "Your muted words can have 1000 characters together. Remove one first",
      failed: "Could not mute the word",
    }[error];
  }

  revalidatePath("/", "layout");
  return "";
};

// Returns an error message, if any.
export const unmute = async (id: number) => {
  const { error } = await unmuteService(id);
  if (error === "unauthenticated") redirect("/login");
  if (error) return "Could not remove the word";

  revalidatePath("/", "layout");
  return "";
};

export const createAppPassword = async (_prevState: unknown, formData: FormData) => {
  // Postgres raises an error for NUL characters.
  const name = String(formData.get("name") ?? "").trim().replaceAll("\0", "");
  const { data, error } = await createAppPasswordService(name);
  if (error === "unauthenticated") redirect("/login");
  if (error) {
    const message = {
      "name-missing": "Enter a name",
      "name-too-long": "Use at most 100 characters",
      "too-many": "You have 20 app passwords. Revoke one first",
      failed: "Could not create a password",
    }[error];
    return { error: message, name, password: "" };
  }

  revalidatePath("/account");
  return { error: "", name, password: data.password };
};

// Returns an error message, if any.
export const deleteAppPassword = async (id: number) => {
  const { error } = await deleteAppPasswordService(id);
  if (error === "unauthenticated") redirect("/login");
  if (error) return "Could not revoke the password";

  revalidatePath("/account");
  return "";
};

export const signOut = async () => {
  await signOutService();
  redirect("/login");
};

export const sendOtp = async (email: string) => {
  const { data, error } = await sendOtpService(email);
  if (error) {
    const message = {
      "invalid-address": "Invalid email address",
      "not-allowed": "This email address is not allowed to sign in",
      "too-soon": "Please wait a minute before requesting another code",
      failed: "Could not send the code",
    }[error];
    return { status: "error", message };
  }

  (await cookies()).set(COOKIE_NAME, data.address, {
    httpOnly: true,
  });
  return { status: "success" };
};

export const verifyOtp = async (email: string, otp: string) => {
  const { error } = await verifyOtpService(email, otp);
  if (error) {
    return { status: "error" }; // the form has the message
  }

  (await cookies()).delete(COOKIE_NAME);
  return { status: "success" };
};

// This feels a little weird to do, but is what the next.js docs suggest
// https://nextjs.org/docs/app/api-reference/functions/redirect#client-component
export const navigate = async (path: string) => {
  redirect(path);
};
