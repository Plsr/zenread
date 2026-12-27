import { getVisitor } from "@/data/context/visitor";
import { signIn } from "@/data/repositories/auth.repo";
import { claim, HOUR } from "@/data/repositories/limits.repo";
import type { Result } from "@/lib/types";

// Signs in, creating the user if new.
export const verifyOtp = async (
  email: string,
  otp: string
): Promise<Result<null, "too-many-attempts" | "sign-in-failed">> => {
  try {
    // Counts right codes too, which are rare: a session lasts 30 days.
    if (!(await claim(`verify:${await getVisitor()}`, 20, HOUR))) {
      return { error: "too-many-attempts" };
    }
    await signIn(email, otp);
  } catch (error) {
    console.error("Sign-in failed", error instanceof Error ? error.message : error);
    return { error: "sign-in-failed" };
  }
  return { data: null };
};
