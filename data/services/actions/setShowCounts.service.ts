import { getUserId } from "@/data/context/session";
import { setShowCounts as saveShowCounts } from "@/data/repositories/settings.repo";
import type { Result } from "@/lib/types";

export const setShowCounts = async (
  show: boolean
): Promise<Result<null, "unauthenticated">> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  await saveShowCounts(userId, show);
  return { data: null };
};
