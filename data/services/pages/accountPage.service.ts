import { getUser } from "@/data/context/session";
import { getSettings } from "@/data/context/settings";
import { listAppPasswords } from "@/data/repositories/appPasswords.repo";
import type { Result } from "@/lib/types";

export const getAccountPage = async (): Promise<
  Result<
    {
      email: string;
      showCounts: boolean;
      shortcuts: boolean;
      appPasswords: { id: number; name: string }[];
      appServer: string; // the address to enter in phone apps
    },
    "unauthenticated"
  >
> => {
  const user = await getUser();
  if (!user) return { error: "unauthenticated" };

  const [{ showCounts, shortcuts }, appPasswords] = await Promise.all([
    getSettings(user.id),
    listAppPasswords(user.id),
  ]);
  return {
    data: {
      email: user.email,
      showCounts,
      shortcuts,
      appPasswords,
      appServer: `${process.env.BETTER_AUTH_URL}/api/greader`,
    },
  };
};
