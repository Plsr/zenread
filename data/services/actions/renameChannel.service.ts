import { getUserId } from "@/data/context/session";
import { renameChannel as saveName } from "@/data/repositories/channels.repo";

// Returns an error message, if any.
export const renameChannel = async (id: number, name: string) => {
  if (!name) return "Enter a name";
  if (name.length > 200) return "Use at most 200 characters";

  try {
    const userId = await getUserId();
    if (!userId) throw new Error("Not signed in");
    await saveName(userId, id, name);
  } catch (error) {
    console.error("Failed to rename feed", error);
    return "Could not rename the feed";
  }
  return "";
};
