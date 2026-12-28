import { checkName, type NameError } from "@/data/context/names";
import { getUserId } from "@/data/context/session";
import {
  moveChannel as saveFolder,
  moveToNewFolder,
} from "@/data/repositories/channels.repo";
import { claim, HOUR } from "@/data/repositories/limits.repo";
import type { Result } from "@/lib/types";

// To the folder with this id, to one called newFolder, or out of any folder.
export const moveChannel = async (
  id: number,
  folder: number | { newFolder: string } | null
): Promise<
  Result<
    null,
    "unauthenticated" | NameError | "too-many-moves" | "not-found" | "failed"
  >
> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  const name = typeof folder === "object" ? folder?.newFolder : undefined;
  const error = name === undefined ? undefined : checkName(name);
  if (error) return { error };

  try {
    if (!(await claim(`move:${userId}`, 600, HOUR))) {
      return { error: "too-many-moves" };
    }
    const isMoved =
      typeof folder === "object" && folder
        ? await moveToNewFolder(userId, id, folder.newFolder)
        : await saveFolder(userId, id, folder);
    if (!isMoved) return { error: "not-found" };
  } catch (error) {
    console.error("Failed to move feed", error);
    return { error: "failed" };
  }
  return { data: null };
};
