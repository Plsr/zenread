import { getUserId } from "@/data/context/session";
import { removeChannel as deleteChannel } from "@/data/repositories/channels.repo";
import type { Result } from "@/lib/types";

export const removeChannel = async (
  id: number
): Promise<Result<null, "unauthenticated" | "failed">> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  try {
    await deleteChannel(userId, id);
  } catch (error) {
    console.error("Failed to remove feed", error);
    return { error: "failed" };
  }
  return { data: null };
};
