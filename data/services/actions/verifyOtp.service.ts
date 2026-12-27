import { signIn } from "@/data/repositories/auth.repo";
import type { Result } from "@/lib/types";

// Signs in, creating the user if new.
export const verifyOtp = async (
  email: string,
  otp: string
): Promise<Result<null, "sign-in-failed">> => {
  try {
    await signIn(email, otp);
  } catch {
    return { error: "sign-in-failed" };
  }
  return { data: null };
};
