"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect, RedirectType } from "next/navigation";
import { addChannel as addChannelService } from "@/data/services/actions/addChannel.service";
import { markAllRead as markAllReadService } from "@/data/services/actions/markAllRead.service";
import { markRead as markReadService } from "@/data/services/actions/markRead.service";
import { markUnread as markUnreadService } from "@/data/services/actions/markUnread.service";
import { refreshFeeds as refreshFeedsService } from "@/data/services/actions/refreshFeeds.service";
import { removeChannel as removeChannelService } from "@/data/services/actions/removeChannel.service";
import { renameChannel as renameChannelService } from "@/data/services/actions/renameChannel.service";
import { retryFeed as retryFeedService } from "@/data/services/actions/retryFeed.service";
import { saveArticle as saveArticleService } from "@/data/services/actions/saveArticle.service";
import { sendOtp as sendOtpService } from "@/data/services/actions/sendOtp.service";
import { setShowCounts as setShowCountsService } from "@/data/services/actions/setShowCounts.service";
import { signOut as signOutService } from "@/data/services/actions/signOut.service";
import { verifyOtp as verifyOtpService } from "@/data/services/actions/verifyOtp.service";
import type { FeedLink } from "@/lib/types";
import { COOKIE_NAME } from "@/lib/util/constants";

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
  const result = await addChannelService(feedUrl);

  if (result.status === "error") {
    // The URL and any choice go back with every error so the form can keep them.
    const { feeds, site } = prevState;
    return {
      ...result,
      feedUrl,
      ...(feeds?.some((feed) => feed.url === feedUrl) && { feeds, site }),
    };
  }
  if (result.status === "choose") {
    return { ...result, message: "", feedUrl, site: feedUrl };
  }

  revalidatePath("/", "layout");
  return {
    status: "success",
    message: "",
    feedUrl: "",
    channelId: result.channelId,
  };
};

export const refreshFeeds = async () => {
  await refreshFeedsService();
  revalidatePath("/", "layout");
};

// Returns what to tell the user, empty if the feed works again.
export const retryFeed = async (channelId: number) => {
  const message = await retryFeedService(channelId);
  revalidatePath("/", "layout");
  return message;
};

export const renameChannel = async (
  id: number,
  _prevState: unknown,
  formData: FormData
) => {
  const name = String(formData.get("name") ?? "").trim();
  const message = await renameChannelService(id, name);

  // The name goes back with every error so the form can keep it.
  if (message) {
    return { status: "error", message, name };
  }

  revalidatePath("/", "layout");
  return { status: "success", message: "", name };
};

export const removeChannel = async (id: number, isOpen: boolean) => {
  const error = await removeChannelService(id);
  if (error) return error;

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
  await markReadService(itemId);
  revalidatePath("/", "layout");
};

// Back to the list, because an open article counts as read.
export const markUnread = async (channelId: number, itemId: number) => {
  await markUnreadService(itemId);
  revalidatePath("/", "layout");
  redirect(`/channel/${Number(channelId)}`, RedirectType.replace);
};

// With confirm in the result, nothing changed yet: ask the user and call again
// with confirmed, which leaves the article.
export const saveArticle = async (
  itemId: number,
  saved: boolean,
  confirmed = false
) => {
  const result = await saveArticleService(itemId, saved, confirmed);
  if (result.error || result.confirm) return result;

  revalidatePath("/", "layout");
  if (confirmed) {
    redirect("/channel/saved", RedirectType.replace);
  }
  return result;
};

export const markAllRead = async (channelId: number, lastId: number) => {
  await markAllReadService(channelId, lastId);
  revalidatePath("/", "layout");
};

export const setShowCounts = async (show: boolean) => {
  await setShowCountsService(show);
  revalidatePath("/", "layout");
};

export const signOut = async () => {
  await signOutService();
  redirect("/login");
};

export const sendOtp = async (email: string) => {
  const result = await sendOtpService(email);
  if ("error" in result) {
    return { status: "error", message: result.error };
  }

  (await cookies()).set(COOKIE_NAME, result.address, {
    httpOnly: true,
  });
  return { status: "success" };
};

export const verifyOtp = async (email: string, otp: string) => {
  const message = await verifyOtpService(email, otp);
  if (message) {
    return { status: "error", message };
  }

  (await cookies()).delete(COOKIE_NAME);
  return { status: "success" };
};

// This feels a little weird to do, but is what the next.js docs suggest
// https://nextjs.org/docs/app/api-reference/functions/redirect#client-component
export const navigate = async (path: string) => {
  redirect(path);
};
