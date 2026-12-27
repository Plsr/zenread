import { getUserId } from "@/data/context/session";
import { setRead } from "@/data/repositories/items";

export const markRead = async (itemId: number) => {
  const userId = await getUserId();
  if (userId) await setRead(userId, itemId, true);
};
