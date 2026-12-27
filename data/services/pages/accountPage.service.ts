import { getUser } from "@/data/context/session";
import { getSettings } from "@/data/repositories/settings.repo";
import type { Result } from "@/lib/types";

export const getAccountPage = async (): Promise<
  Result<{ email: string; showCounts: boolean }, "unauthenticated">
> => {
  const user = await getUser();
  if (!user) return { error: "unauthenticated" };

  const { showCounts } = await getSettings(user.id);
  return { data: { email: user.email, showCounts } };
};
