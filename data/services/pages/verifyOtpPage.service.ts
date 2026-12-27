import { getSession } from "@/data/repositories/auth.repo";
import type { Result } from "@/lib/types";

// Takes the cookies, because headers() lacks a session that was just created.
export const getVerifyOtpPage = async (
  cookie: string
): Promise<Result<{ signedIn: boolean }>> => ({
  data: { signedIn: Boolean(await getSession(new Headers({ cookie }))) },
});
