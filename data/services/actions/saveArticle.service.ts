import { getUserId } from "@/data/context/session";
import { setSaved } from "@/data/repositories/items.repo";
import type { Result } from "@/lib/types";

// After "confirmation-needed", nothing changed yet: ask the user and call again
// with confirmed.
export const saveArticle = async (
  itemId: number,
  saved: boolean,
  confirmed: boolean
): Promise<
  Result<
    null,
    "unauthenticated" | "confirmation-needed" | "article-not-found" | "no-room" | "failed"
  >
> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  try {
    const result = await setSaved(userId, itemId, saved, confirmed);
    if (result === "unconfirmed") return { error: "confirmation-needed" };
    if (result === "gone") return { error: "article-not-found" };
    if (result === "full") return { error: "no-room" };
  } catch (error) {
    console.error("Failed to save article", error);
    return { error: "failed" };
  }
  return { data: null };
};
