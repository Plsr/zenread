import { getUserId } from "@/data/context/session";
import { removeFolder as deleteFolder } from "@/data/repositories/folders.repo";
import type { Result } from "@/lib/types";

// Its feeds stay.
export const removeFolder = async (
  id: number
): Promise<Result<null, "unauthenticated" | "failed">> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  try {
    await deleteFolder(userId, id);
  } catch (error) {
    console.error("Failed to delete folder", error);
    return { error: "failed" };
  }
  return { data: null };
};
