import { getUserId } from "@/data/context/session";
import type { Result } from "@/lib/types";

export const getLandingPage = async (): Promise<Result<{ signedIn: boolean }>> => ({
  data: { signedIn: Boolean(await getUserId()) },
});
