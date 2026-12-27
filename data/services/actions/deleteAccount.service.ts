import { headers } from "next/headers";
import { getUser } from "@/data/context/session";
import { signOut } from "@/data/repositories/auth.repo";
import { deleteUser } from "@/data/repositories/users.repo";
import type { Result } from "@/lib/types";

// The user types their email address to confirm.
export const deleteAccount = async (
  email: string
): Promise<Result<null, "unauthenticated" | "wrong-email" | "failed">> => {
  const user = await getUser();
  if (!user) return { error: "unauthenticated" };
  if (email.toLowerCase() !== user.email) return { error: "wrong-email" };

  try {
    await deleteUser(user.id);
  } catch (error) {
    console.error("Failed to delete account", error);
    return { error: "failed" };
  }

  // The session is gone already, this clears its cookie.
  await signOut(await headers());
  return { data: null };
};
