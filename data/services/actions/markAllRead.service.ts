import { getMuted } from "@/data/context/mutes";
import { getUserId } from "@/data/context/session";
import { markAllRead as saveAllRead } from "@/data/repositories/items.repo";
import type { MutedError, Result } from "@/lib/types";

export const markAllRead = async (
  newest: [number, number][],
  showHidden: boolean
): Promise<Result<{ marked: number | null }, "unauthenticated" | MutedError>> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  // Hidden articles stay unread, unless the list showed them.
  const mutedIds = showHidden ? [] : await getMuted(userId);
  if (typeof mutedIds === "string") return { error: mutedIds };

  const marked = await saveAllRead(userId, newest, showHidden, mutedIds);
  return { data: { marked } };
};
