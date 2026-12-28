import { getUserId } from "@/data/context/session";
import { addAppPassword } from "@/data/repositories/appPasswords.repo";
import type { Result } from "@/lib/types";

// Returns the password, which cannot be shown again.
export const createAppPassword = async (
  name: string
): Promise<
  Result<
    { password: string },
    "unauthenticated" | "name-missing" | "name-too-long" | "too-many" | "failed"
  >
> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };
  if (!name) return { error: "name-missing" };
  if (name.length > 100) return { error: "name-too-long" };

  try {
    const password = await addAppPassword(userId, name);
    return password ? { data: { password } } : { error: "too-many" };
  } catch (error) {
    console.error("Failed to create app password", error);
    return { error: "failed" };
  }
};
