import { getUserId } from "@/data/context/session";
import { getIcon } from "@/data/repositories/icons.repo";
import type { Result } from "@/lib/types";

export const getFeedIconRoute = async (
  channelId: string
): Promise<
  Result<{ body: Buffer; type: string }, "unauthenticated" | "not-found">
> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };
  if (!/^\d{1,9}$/.test(channelId)) return { error: "not-found" };

  const icon = await getIcon(userId, Number(channelId));
  return icon ? { data: icon } : { error: "not-found" };
};
