import { getUserId } from "@/data/context/session";
import { renameChannel as saveName } from "@/data/repositories/channels.repo";
import type { Result } from "@/lib/types";

export const renameChannel = async (
  id: number,
  name: string
): Promise<
  Result<null, "unauthenticated" | "name-missing" | "name-too-long" | "failed">
> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  if (!name) return { error: "name-missing" };
  if (name.length > 200) return { error: "name-too-long" };

  try {
    await saveName(userId, id, name);
  } catch (error) {
    console.error("Failed to rename feed", error);
    return { error: "failed" };
  }
  return { data: null };
};
