import { getUserId } from "@/data/context/session";
import { setDisplay as saveDisplay } from "@/data/repositories/channels.repo";
import type { Result } from "@/lib/types";

// days is what the user typed, empty for never.
export const setDisplay = async (
  id: number,
  inAll: boolean,
  days: string
): Promise<Result<null, "unauthenticated" | "invalid-days" | "failed">> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  if (days && !(/^\d{1,4}$/.test(days) && Number(days) >= 1)) {
    return { error: "invalid-days" };
  }

  try {
    await saveDisplay(userId, id, inAll, Number(days) || null);
  } catch (error) {
    console.error("Failed to change feed settings", error);
    return { error: "failed" };
  }
  return { data: null };
};
