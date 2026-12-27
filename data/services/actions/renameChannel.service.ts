import { checkName, type NameError } from "@/data/context/names";
import { getUserId } from "@/data/context/session";
import { renameChannel as saveName } from "@/data/repositories/channels.repo";
import type { Result } from "@/lib/types";

export const renameChannel = async (
  id: number,
  name: string
): Promise<Result<null, "unauthenticated" | NameError | "failed">> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  const error = checkName(name);
  if (error) return { error };

  try {
    await saveName(userId, id, name);
  } catch (error) {
    console.error("Failed to rename feed", error);
    return { error: "failed" };
  }
  return { data: null };
};
