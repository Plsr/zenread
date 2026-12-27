import { headers } from "next/headers";
import { signOut as endSession } from "@/data/repositories/auth.repo";
import type { Result } from "@/lib/types";

export const signOut = async (): Promise<Result<null>> => {
  await endSession(await headers());
  return { data: null };
};
