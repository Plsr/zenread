import { getUserId } from "@/data/context/session";
import { markAllRead as saveAllRead } from "@/data/repositories/items.repo";
import type { Result } from "@/lib/types";

export const markAllRead = async (
  newest: [number, number][],
  showHidden: boolean
): Promise<Result<null, "unauthenticated">> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  await saveAllRead(userId, newest, showHidden);
  return { data: null };
};
