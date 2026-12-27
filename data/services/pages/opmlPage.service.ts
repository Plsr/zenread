import { getChannels } from "@/data/context/channels";
import { getUserId } from "@/data/context/session";
import type { Result } from "@/lib/types";

export const getOpmlPage = async (): Promise<
  Result<{ feedCount: number }, "unauthenticated">
> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  return { data: { feedCount: (await getChannels(userId)).length } };
};
