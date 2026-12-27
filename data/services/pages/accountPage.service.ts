import { getUser } from "@/data/context/session";
import { getSettings } from "@/data/context/settings";
import type { Result } from "@/lib/types";

export const getAccountPage = async (): Promise<
  Result<
    { email: string; showCounts: boolean; shortcuts: boolean },
    "unauthenticated"
  >
> => {
  const user = await getUser();
  if (!user) return { error: "unauthenticated" };

  const { showCounts, shortcuts } = await getSettings(user.id);
  return { data: { email: user.email, showCounts, shortcuts } };
};
