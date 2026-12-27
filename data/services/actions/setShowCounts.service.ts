import { getUserId } from "@/data/context/session";
import { setShowCounts as saveShowCounts } from "@/data/repositories/settings.repo";

export const setShowCounts = async (show: boolean) => {
  const userId = await getUserId();
  if (userId) await saveShowCounts(userId, show);
};
