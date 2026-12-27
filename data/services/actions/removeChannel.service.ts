import { getUserId } from "@/data/context/session";
import { removeChannel as deleteChannel } from "@/data/repositories/channels.repo";

// Returns an error message, if any.
export const removeChannel = async (id: number) => {
  try {
    const userId = await getUserId();
    if (!userId) throw new Error("Not signed in");
    await deleteChannel(userId, id);
  } catch (error) {
    console.error("Failed to remove feed", error);
    return "Could not remove the feed";
  }
  return "";
};
