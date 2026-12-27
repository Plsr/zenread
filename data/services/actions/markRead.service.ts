import { getUserId } from "@/data/context/session";
import { setRead } from "@/data/repositories/items.repo";
import type { Result } from "@/lib/types";

export const markRead = async (
  itemId: number
): Promise<Result<null, "unauthenticated">> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  await setRead(userId, itemId, true);
  return { data: null };
};
