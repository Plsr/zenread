import { getUserId } from "@/data/context/session";
import { setRead } from "@/data/repositories/items.repo";

export const markUnread = async (itemId: number) => {
  const userId = await getUserId();
  if (userId) await setRead(userId, itemId, false);
};
