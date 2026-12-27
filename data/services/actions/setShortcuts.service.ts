import { getUserId } from "@/data/context/session";
import { setShortcuts as saveShortcuts } from "@/data/repositories/settings.repo";
import type { Result } from "@/lib/types";

export const setShortcuts = async (
  shortcuts: boolean
): Promise<Result<null, "unauthenticated">> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  await saveShortcuts(userId, shortcuts);
  return { data: null };
};
