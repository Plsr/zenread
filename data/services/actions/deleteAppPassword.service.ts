import { getUserId } from "@/data/context/session";
import { removeAppPassword } from "@/data/repositories/appPasswords.repo";
import type { Result } from "@/lib/types";

export const deleteAppPassword = async (
  id: number
): Promise<Result<null, "unauthenticated" | "failed">> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  try {
    await removeAppPassword(userId, id);
  } catch (error) {
    console.error("Failed to revoke app password", error);
    return { error: "failed" };
  }
  return { data: null };
};
