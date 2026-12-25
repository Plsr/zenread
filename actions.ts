"use server";

import { ItemContent } from "./components/blocks/ItemContent";
import {
  addChannel as addChannelDb,
  deleteUser,
  getChannels,
  getFeedTitle,
  importChannels,
  markFeedDue,
  markFeedsDue,
  removeChannel as removeChannelDb,
  renameChannel as renameChannelDb,
  moveChannel as moveChannelDb,
  moveToNewFolder,
  removeFolder as removeFolderDb,
  renameFolder as renameFolderDb,
  setDisplay as setDisplayDb,
  setFolderCollapsed as setFolderCollapsedDb,
  setShortcuts as setShortcutsDb,
  setShowCounts as setShowCountsDb,
  getSettings,
  setUnreadOnly as setUnreadOnlyDb,
} from "./lib/database";
import {
  createAppPassword as createAppPasswordDb,
  deleteAppPassword as deleteAppPasswordDb,
  MAX_PASSWORDS,
} from "./lib/appPasswords";
import { type FeedLink, loadFeedOrLinks, parseAddress } from "./lib/discover";
import { loadFeed } from "./lib/feed";
import { LoadError } from "./lib/fetchUrl";
import {
  getFullText,
  getItems,
  markAllRead as markAllReadDb,
  setRead,
  setSaved,
} from "./lib/items";
import { parseList } from "./lib/list";
import { addMute, MAX_LENGTH, removeMute as removeMuteDb } from "./lib/mutes";
import { itemRows } from "./components/blocks/itemRows";
import { auth, getUser, getUserId, sendOtpEmail } from "./lib/auth";
import { claim, DAY, getVisitor, HOUR, isAvailable, release } from "./lib/limits";
import { pool } from "./lib/db";
import { parseOpml } from "./lib/opml";
import { refreshDue } from "./lib/refresh";
import { format } from "date-fns";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect, RedirectType } from "next/navigation";
import { after } from "next/server";
import { createElement } from "react";
import { COOKIE_NAME } from "./lib/util/constants";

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
  // The URL and any choice go back with every error so the form can keep them.
  const { feeds, site } = prevState;
  const fail = (message: string) => ({
    status: "error",
    message,
    feedUrl,
    ...(feeds?.some((feed) => feed.url === feedUrl) && { feeds, site }),
  });
  const added = (channelId: number) => ({
    status: "success",
    message: "",
    feedUrl: "",
    channelId,
  });

  const userId = await getUserId();
  if (!userId) {
    return fail("Please sign in first");
  }

  let url = parseAddress(feedUrl)?.href;
  if (!url) {
    return fail("Enter a web address, such as example.com");
  }

  // Opens the feed even if its server is down right now.
  const channels = await getChannels();
  const subscribed = (url: string) => channels.find((c) => c.url === url)?.id;
  let channelId = subscribed(url);
  if (channelId !== undefined) return added(channelId);

  if (!(await claim(`add:${userId}`, 60, HOUR))) {
    return fail("You are adding feeds very fast. Try again in an hour");
  }

  let feed;
  let title = await getFeedTitle(url);
  let found = "";
  if (title === undefined) {
    try {
      const result = await loadFeedOrLinks(url);

      if ("feed" in result) {
        feed = result.feed;
        title = feed.title;
      } else if (result.links.length === 0) {
        return fail(
          "No feed found at this address. If you know the feed’s own address, paste that instead."
        );
      } else if (result.links.length > 1) {
        return {
          status: "choose",
          message: "",
          feedUrl,
          feeds: result.links,
          site: feedUrl,
        };
      } else {
        url = result.links[0].url;
        channelId = subscribed(url);
        if (channelId !== undefined) return added(channelId);
        found = "Found this site’s feed, but could not load it. ";
        title = await getFeedTitle(url);
        if (title === undefined) {
          feed = await loadFeed(url);
          title = feed.title;
        }
      }
    } catch (error) {
      console.error("Failed to load feed", error);
      return fail(
        found +
          (error instanceof LoadError
            ? error.message
            : "Could not load a feed from this address")
      );
    }
  }

  try {
    channelId = await addChannelDb(url, title.slice(0, 200) || new URL(url).host, feed);
  } catch (error) {
    if ((error as { code?: string }).code === "ZR001") {
      return fail("You have reached the limit of 200 feeds");
    }
    console.error("Failed to save feed", error);
    return fail("Could not save the feed");
  }

  revalidatePath("/", "layout");
  return added(channelId);
};

// Waits for due feeds, but not for the slowest servers. Returns whether all of
// them are done.
const fetchDueFeeds = async () => {
  const isDone = await Promise.race([
    refreshDue().then(() => true),
    new Promise<boolean>((resolve) => setTimeout(resolve, 10_000, false)),
  ]);
  revalidatePath("/", "layout");
  return isDone;
};

export type ImportState = {
  error: string;
  result?: Awaited<ReturnType<typeof importChannels>>;
};

export const importOpml = async (
  _prevState: ImportState,
  formData: FormData
): Promise<ImportState> => {
  const userId = await getUserId();
  if (!userId) {
    return { error: "Please sign in first" };
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choose an OPML file" };
  }

  try {
    const subscriptions = parseOpml(Buffer.from(await file.arrayBuffer()));
    // Otherwise importing and removing lists would make the server load feeds
    // without end.
    if (!(await claim(`import:${userId}`, 10, DAY))) {
      return { error: "You have imported 10 files today. Try again tomorrow" };
    }
    const result = await importChannels(subscriptions);
    void refreshDue(); // the articles arrive in the background
    return { error: "", result };
  } catch (error) {
    if (error instanceof LoadError) return { error: error.message };
    console.error("Failed to import feeds", error);
    return {
      error: "Could not save every feed. Import the file again to add the rest",
    };
  } finally {
    revalidatePath("/", "layout");
  }
};

// Returns the article as rendered on the server, where it is sanitized.
export const showFullText = async (itemId: number) => {
  try {
    const text = await getFullText(itemId);
    if (!text) return { error: "This article is no longer available" };

    return {
      date: format(text.fetchedAt, "d MMM yyyy"),
      content: createElement(ItemContent, {
        content: text.html,
        baseUrl: text.url,
      }),
    };
  } catch (error) {
    if (error instanceof LoadError) return { error: error.message };
    console.error("Failed to load the full article", error);
    return { error: "Could not load the full article" };
  }
};

export const refreshFeeds = async () => {
  if (!(await getUserId())) return;

  await markFeedsDue();
  await fetchDueFeeds();
};

// Returns what to tell the user, empty if the feed works again.
export const retryFeed = async (channelId: number) => {
  if (!(await markFeedDue(channelId))) {
    return "Tried less than a minute ago. Please wait a moment.";
  }
  const isDone = await fetchDueFeeds();

  const channel = (await getChannels()).find(({ id }) => id === channelId);
  if (!channel?.broken) return "";
  return isDone
    ? "Tried just now, still not working."
    : "This takes longer than usual. Reload the page in a minute.";
};

const nameError = (name: string) =>
  !name ? "Enter a name" : name.length > 200 ? "Use at most 200 characters" : "";

export const renameChannel = async (
  id: number,
  _prevState: unknown,
  formData: FormData
) => {
  const name = String(formData.get("name") ?? "").trim();
  // The name goes back with every error so the form can keep it.
  const fail = (message: string) => ({ status: "error", message, name });

  if (nameError(name)) {
    return fail(nameError(name));
  }

  try {
    await renameChannelDb(id, name);
  } catch (error) {
    console.error("Failed to rename feed", error);
    return fail("Could not rename the feed");
  }

  revalidatePath("/", "layout");
  return { status: "success", message: "", name };
};

export const removeChannel = async (id: number, isOpen: boolean) => {
  try {
    await removeChannelDb(id);
  } catch (error) {
    console.error("Failed to remove feed", error);
    return "Could not remove the feed";
  }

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
  if (!(await getUserId())) return;

  await setRead(itemId, true);
  revalidatePath("/", "layout");
};

// Back to the list, because an open article counts as read. Pass null as the
// list if the article is not open.
export const markUnread = async (
  listKey: string | null,
  itemId: number
) => {
  if (!(await getUserId())) return;

  await setRead(itemId, false);
  revalidatePath("/", "layout");
  if (listKey === null) return;
  redirect(`/channel/${parseList(listKey) ? listKey : ""}`, RedirectType.replace);
};

// Returns an error message, if any. With confirm, nothing changed yet: ask the
// user and call again with confirmed, which leaves the article.
export const saveArticle = async (
  itemId: number,
  saved: boolean,
  confirmed = false
): Promise<{ error: string; confirm?: boolean }> => {
  try {
    const result = await setSaved(itemId, saved, confirmed);
    if (result === "unconfirmed") return { error: "", confirm: true };
    if (result === "gone") {
      return { error: "This article is no longer available" };
    }
    if (result === "full") {
      return {
        error:
          "Your saved articles have reached the limit of 100 MB. Remove some of them first",
      };
    }
  } catch (error) {
    console.error("Failed to save article", error);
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

export const markAllRead = async (
  newest: [number, number][],
  showHidden: boolean
) => {
  if (!(await getUserId())) return;

  try {
    await markAllReadDb(newest, showHidden);
  } catch (error) {
    if (error instanceof LoadError) return `${error.message}.`;
    throw error;
  }
  revalidatePath("/", "layout");
};

// Reads only, but a lot. The first page comes with the list itself.
export const loadMore = async (
  listKey: string,
  after: { id: number; sort: number }
) => {
  const list = parseList(listKey);
  const userId = await getUserId();
  if (!userId || !list) return { rows: [], more: false };
  if (!(await claim(`more:${userId}`, 600, HOUR))) {
    return { error: "You are loading articles very fast. Try again in an hour" };
  }

  const { unreadOnly } = await getSettings();
  try {
    const { items, more } = await getItems(list, unreadOnly, after);
    return { rows: itemRows(items, list, await getChannels()), more };
  } catch (error) {
    if (error instanceof LoadError) return { error: `${error.message}.` };
    throw error;
  }
};

export const setUnreadOnly = async (value: boolean) => {
  if (!(await getUserId())) return;

  await setUnreadOnlyDb(value);
  revalidatePath("/", "layout");
};

// folder is the id of a folder, "new" for one called name, or "" for none.
export const moveChannel = async (id: number, formData: FormData) => {
  const userId = await getUserId();
  if (!userId) return "Please sign in first";

  const folder = String(formData.get("folder") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const error = folder === "new" && nameError(name);
  if (error) return error;

  try {
    if (!(await claim(`move:${userId}`, 600, HOUR))) {
      return "You are moving feeds very fast. Try again in an hour";
    }
    if (folder === "new") await moveToNewFolder(id, name);
    else await moveChannelDb(id, Number(folder) || null);
  } catch (error) {
    console.error("Failed to move feed", error);
    return "Could not move the feed";
  }

  revalidatePath("/", "layout");
  return "";
};

export const setDisplay = async (id: number, formData: FormData) => {
  if (!(await getUserId())) return "Please sign in first";

  const days = String(formData.get("days") ?? "").trim();
  if (days && !(/^\d{1,4}$/.test(days) && Number(days) >= 1)) {
    return "Enter a number of days from 1 to 9999, or leave it empty";
  }

  try {
    await setDisplayDb(id, formData.has("inAll"), Number(days) || null);
  } catch (error) {
    console.error("Failed to change feed settings", error);
    return "Could not save the settings";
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
  const fail = (message: string) => ({ status: "error", message, name });

  if (!(await getUserId())) return fail("Please sign in first");
  if (nameError(name)) return fail(nameError(name));

  try {
    if (!(await renameFolderDb(id, name))) {
      return fail("You already have a folder with this name");
    }
  } catch (error) {
    console.error("Failed to rename folder", error);
    return fail("Could not rename the folder");
  }

  revalidatePath("/", "layout");
  return { status: "success", message: "", name };
};

export const removeFolder = async (id: number, isOpen: boolean) => {
  if (!(await getUserId())) return "Please sign in first";

  try {
    await removeFolderDb(id);
  } catch (error) {
    console.error("Failed to delete folder", error);
    return "Could not delete the folder";
  }

  revalidatePath("/", "layout");
  if (isOpen) redirect("/channel/all", RedirectType.replace);
  return "";
};

// Nothing to revalidate: the browser already shows it.
export const setFolderCollapsed = async (id: number, collapsed: boolean) => {
  if (await getUserId()) await setFolderCollapsedDb(id, collapsed);
};

export const setShortcuts = async (value: boolean) => {
  if (!(await getUserId())) return;

  await setShortcutsDb(value);
  revalidatePath("/", "layout");
};

export const setShowCounts = async (show: boolean) => {
  if (!(await getUserId())) return;

  await setShowCountsDb(show);
  revalidatePath("/", "layout");
};

// Returns an error message, if any.
export const mute = async (formData: FormData) => {
  if (!(await getUserId())) return "Please sign in first";

  // Postgres refuses control characters and halves of characters.
  const word = String(formData.get("word") ?? "")
    .toWellFormed()
    .normalize("NFC")
    .replace(/[\s\p{Cc}]+/gu, " ")
    .trim();
  if (word.length > MAX_LENGTH) return `Enter at most ${MAX_LENGTH} characters`;

  try {
    const error = await addMute(word, Number(formData.get("feed")) || null);
    if (error) return error;
  } catch (error) {
    console.error("Failed to mute", error);
    return "Could not mute the word";
  }

  revalidatePath("/", "layout");
  return "";
};

export const unmute = async (id: number) => {
  if (!(await getUserId())) return "Please sign in first";

  try {
    await removeMuteDb(id);
  } catch (error) {
    console.error("Failed to unmute", error);
    return "Could not remove the word";
  }

  revalidatePath("/", "layout");
  return "";
};

export const createAppPassword = async (_prevState: unknown, formData: FormData) => {
  const userId = await getUserId();
  const name = String(formData.get("name") ?? "").trim().replaceAll("\0", "");
  const fail = (error: string) => ({ error, name, password: "" });

  if (!userId) return fail("Please sign in first");
  if (!name) return fail("Enter a name");
  if (name.length > 100) return fail("Use at most 100 characters");

  let password;
  try {
    password = await createAppPasswordDb(userId, name);
  } catch (error) {
    console.error("Failed to create app password", error);
    return fail("Could not create a password");
  }
  if (!password) {
    return fail(`You have ${MAX_PASSWORDS} app passwords. Revoke one first`);
  }

  revalidatePath("/account");
  return { error: "", name, password };
};

// Returns an error message, if any.
export const deleteAppPassword = async (id: number) => {
  const userId = await getUserId();
  if (!userId) return "Please sign in first";

  try {
    await deleteAppPasswordDb(userId, id);
  } catch (error) {
    console.error("Failed to revoke app password", error);
    return "Could not revoke the password";
  }

  revalidatePath("/account");
  return "";
};

export const signOut = async () => {
  await auth.api.signOut({ headers: await headers() });
  redirect("/login");
};

// auth.api calls skip better-auth's rate limiter, hence the cooldown here.
export const sendOtp = async (email: string) => {
  const address = email.toLowerCase();
  const tooSoon = {
    status: "error",
    message: "Please wait a minute before requesting another code",
  };

  // One plain address only: nodemailer would mail every entry of a list, and
  // reads "a(1)@x.com" as a@x.com, which would get around the cooldown.
  if (!/^[^\s@,;:<>()[\]\\"]+@[^\s@,;:<>()[\]\\"]+\.[^\s@,;:<>()[\]\\"]+$/.test(address)) {
    return { status: "error", message: "Invalid email address" };
  }

  // Unset means anyone may sign up. Checking here is enough: this is the only
  // place a sign-in code is created.
  const allowed = process.env.ALLOWED_EMAILS;
  if (allowed && !allowed.toLowerCase().split(",").map((a) => a.trim()).includes(address)) {
    return { status: "error", message: "This email address is not allowed to sign in" };
  }

  const send = async () => {
    try {
      // Created and sent separately: sendVerificationOTP swallows SMTP errors.
      const otp = await auth.api.createVerificationOTP({
        body: { email: address, type: "sign-in" },
      });
      await sendOtpEmail(address, otp);
    } catch (error) {
      await pool.query("DELETE FROM otp_cooldown WHERE email = $1", [address]);
      await release(`code:${address}`);
      throw error;
    }
  };

  try {
    // Before the cooldown, or a blocked visitor could keep renewing that for
    // someone else's address.
    const visitorKey = `codes:${await getVisitor()}`;
    if (!(await claim(visitorKey, 10, DAY))) {
      return {
        status: "error",
        message: "Too many codes requested from your network. Try again tomorrow",
      };
    }

    // Not derived from better-auth's verification row: that one is deleted
    // after too many wrong codes. A single statement, so parallel sends lose.
    const claimed = await pool.query(
      `INSERT INTO otp_cooldown (email) VALUES ($1)
       ON CONFLICT (email) DO UPDATE SET sent_at = now()
       WHERE otp_cooldown.sent_at < now() - interval '60 seconds'`,
      [address]
    );

    if (!claimed.rowCount) {
      await release(visitorKey); // no code was sent
      return tooSoon;
    }

    if (!(await claim(`code:${address}`, 20, DAY))) {
      return {
        status: "error",
        message: "Too many codes requested for this address. Try again tomorrow",
      };
    }

    // Only addresses without an account share a daily allowance, so using it up
    // locks nobody out. The answer must not tell the two kinds apart, not even
    // by its timing: once the allowance is gone, existing users are mailed after
    // the response and new ones not at all. /verify-otp mentions the limit.
    const setting = process.env.SIGN_UP_CODES_PER_DAY ?? "";
    const dailySignUps = /^\d{1,9}$/.test(setting) ? Number(setting) : 100;
    const user = await pool.query('SELECT 1 FROM "user" WHERE email = $1', [address]);
    const signUpsOpen = user.rowCount
      ? await isAvailable("sign-ups", dailySignUps)
      : await claim("sign-ups", dailySignUps, DAY);

    if (signUpsOpen) {
      try {
        await send();
      } catch (error) {
        // An outage of the mail server must not use up everyone's allowance.
        // The visitor's own stays used, which limits sending to bad addresses.
        if (!user.rowCount) await release("sign-ups");
        throw error;
      }
    } else if (user.rowCount) {
      after(() => send().catch((error) => console.error("Failed to send OTP", error)));
    }
  } catch (error) {
    console.error("Failed to send OTP", error);
    return {
      status: "error",
      message: "Could not send the code",
    };
  }

  (await cookies()).set(COOKIE_NAME, address, {
    httpOnly: true,
  });

  return {
    status: "success",
  };
};

export const verifyOtp = async (email: string, otp: string) => {
  try {
    // Counts right codes too, which are rare: a session lasts 30 days.
    if (!(await claim(`verify:${await getVisitor()}`, 20, HOUR))) {
      return {
        status: "error",
        message: "Too many attempts from your network. Try again in an hour.",
      };
    }
    await auth.api.signInEmailOTP({ body: { email, otp } });
  } catch (error) {
    console.error("Sign-in failed", error instanceof Error ? error.message : error);
    return {
      status: "error",
      message: "That code didn’t work. Check it or request a new one.",
    };
  }

  (await cookies()).delete(COOKIE_NAME);

  return {
    status: "success",
  };
};

export const deleteAccount = async (_prevState: string, formData: FormData) => {
  const user = await getUser();

  if (!user) {
    redirect("/login");
  }
  if (String(formData.get("email") ?? "").trim().toLowerCase() !== user.email) {
    return "This is not the email address of your account";
  }

  try {
    await deleteUser(user.id);
  } catch (error) {
    console.error("Failed to delete account", error);
    return "Could not delete your account";
  }

  // The session is gone already, this clears its cookie.
  await auth.api.signOut({ headers: await headers() });
  redirect("/");
};

// This feels a little weird to do, but is what the next.js docs suggest
// https://nextjs.org/docs/app/api-reference/functions/redirect#client-component
export const navigate = async (path: string) => {
  redirect(path);
};
