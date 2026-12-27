import { getChannels } from "@/data/context/channels";
import { getUserId } from "@/data/context/session";
import { listSavedItems } from "@/data/repositories/items.repo";

// The articles come later, so that the page need not wait. Undefined if signed out.
export const getSavedLayout = async () => {
  const userId = await getUserId();
  if (!userId) return;

  return { channels: await getChannels(userId), items: listSavedItems(userId) };
};
