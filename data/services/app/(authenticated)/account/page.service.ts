import { getUser } from "@/data/context/session";
import { getShowCounts } from "@/data/repositories/settings.repo";

// Undefined if signed out.
export const getAccountPage = async () => {
  const user = await getUser();
  if (!user) return;

  return { email: user.email, showCounts: await getShowCounts(user.id) };
};
