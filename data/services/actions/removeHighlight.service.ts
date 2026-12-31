import { getUserId } from "@/data/context/session";
import { removeHighlight as deleteHighlight } from "@/data/repositories/highlights.repo";
import type { Result } from "@/lib/types";

export const removeHighlight = async (
  id: number
): Promise<Result<null, "unauthenticated" | "failed">> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  try {
    await deleteHighlight(userId, id);
  } catch (error) {
    console.error("Failed to remove highlight", error);
    return { error: "failed" };
  }
  return { data: null };
};
