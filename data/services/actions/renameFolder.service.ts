import { checkName, type NameError } from "@/data/context/names";
import { getUserId } from "@/data/context/session";
import { renameFolder as saveName } from "@/data/repositories/folders.repo";
import type { Result } from "@/lib/types";

export const renameFolder = async (
  id: number,
  name: string
): Promise<
  Result<null, "unauthenticated" | NameError | "name-taken" | "failed">
> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  const error = checkName(name);
  if (error) return { error };

  try {
    if (!(await saveName(userId, id, name))) return { error: "name-taken" };
  } catch (error) {
    console.error("Failed to rename folder", error);
    return { error: "failed" };
  }
  return { data: null };
};
