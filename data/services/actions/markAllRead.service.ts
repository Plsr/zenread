import { getUserId } from "@/data/context/session";
import { markAllRead as saveAllRead } from "@/data/repositories/items.repo";

export const markAllRead = async (channelId: number, lastId: number) => {
  const userId = await getUserId();
  if (userId) await saveAllRead(userId, channelId, lastId);
};
