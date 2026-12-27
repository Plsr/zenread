import { getUserId } from "@/data/context/session";
import { setSaved } from "@/data/repositories/items.repo";

// Returns an error message, if any. With confirm, nothing changed yet: ask the
// user and call again with confirmed.
export const saveArticle = async (
  itemId: number,
  saved: boolean,
  confirmed: boolean
): Promise<{ error: string; confirm?: boolean }> => {
  try {
    const userId = await getUserId();
    if (!userId) throw new Error("Not signed in");
    const result = await setSaved(userId, itemId, saved, confirmed);
    if (result === "unconfirmed") return { error: "", confirm: true };
    if (result === "gone") {
      return { error: "This article is no longer available" };
    }
  } catch (error) {
    console.error("Failed to save article", error);
    return {
      error: saved ? "Could not save the article" : "Could not remove the article",
    };
  }
  return { error: "" };
};
