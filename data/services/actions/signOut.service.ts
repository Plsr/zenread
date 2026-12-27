import { headers } from "next/headers";
import { signOut as endSession } from "@/data/repositories/auth.repo";

export const signOut = async () => {
  await endSession(await headers());
};
