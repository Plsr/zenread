import { getSession } from "@/data/repositories/auth.repo";

// Takes the cookies, because headers() lacks a session that was just created.
export const getVerifyOtpPage = async (cookie: string) => ({
  signedIn: Boolean(await getSession(new Headers({ cookie }))),
});
