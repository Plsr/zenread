import { getUserId } from "@/data/context/session";
import { setUnreadOnly as saveUnreadOnly } from "@/data/repositories/settings.repo";
import type { Result } from "@/lib/types";

export const setUnreadOnly = async (
  unreadOnly: boolean
): Promise<Result<null, "unauthenticated">> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  await saveUnreadOnly(userId, unreadOnly);
  return { data: null };
};
