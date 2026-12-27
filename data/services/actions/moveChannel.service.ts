import { checkName, type NameError } from "@/data/context/names";
import { getUserId } from "@/data/context/session";
import { HOUR } from "@/data/context/visitor";
import {
  moveChannel as saveFolder,
  moveToNewFolder,
} from "@/data/repositories/channels.repo";
import { claim } from "@/data/repositories/limits.repo";
import type { Result } from "@/lib/types";

// To the folder with this id, to one called newFolder, or out of any folder.
export const moveChannel = async (
  id: number,
  folder: number | { newFolder: string } | null
): Promise<
  Result<null, "unauthenticated" | NameError | "too-many-moves" | "failed">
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
    if (typeof folder === "object" && folder) {
      await moveToNewFolder(userId, id, folder.newFolder);
    } else {
      await saveFolder(userId, id, folder);
    }
  } catch (error) {
    console.error("Failed to move feed", error);
    return { error: "failed" };
  }
  return { data: null };
};
