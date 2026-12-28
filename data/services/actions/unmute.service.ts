import { getUserId } from "@/data/context/session";
import { removeMute } from "@/data/repositories/mutes.repo";
import type { Result } from "@/lib/types";

export const unmute = async (
  id: number
): Promise<Result<null, "unauthenticated" | "failed">> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  try {
    await removeMute(userId, id);
  } catch (error) {
    console.error("Failed to unmute", error);
    return { error: "failed" };
  }
  return { data: null };
};
