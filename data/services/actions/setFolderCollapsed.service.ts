import { getUserId } from "@/data/context/session";
import { setFolderCollapsed as saveCollapsed } from "@/data/repositories/folders.repo";
import type { Result } from "@/lib/types";

export const setFolderCollapsed = async (
  id: number,
  collapsed: boolean
): Promise<Result<null, "unauthenticated">> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  await saveCollapsed(userId, id, collapsed);
  return { data: null };
};
