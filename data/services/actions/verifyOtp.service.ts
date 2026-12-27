import { signIn } from "@/data/repositories/auth.repo";

// Signs in, creating the user if new. Returns an error message, if any.
export const verifyOtp = async (email: string, otp: string) => {
  try {
    await signIn(email, otp);
  } catch (error) {
    return error instanceof Error ? error.message : "Sign-in failed";
  }
  return "";
};
