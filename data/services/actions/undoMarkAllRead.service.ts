import { getUserId } from "@/data/context/session";
import { undoMarkAllRead as saveUnread } from "@/data/repositories/items.repo";
import type { Result } from "@/lib/types";

export const undoMarkAllRead = async (
  marked: number,
  openedSince: number[]
): Promise<Result<null, "unauthenticated">> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  await saveUnread(userId, marked, openedSince);
  return { data: null };
};
