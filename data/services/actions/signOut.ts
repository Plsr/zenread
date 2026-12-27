import { headers } from "next/headers";
import { signOut as endSession } from "@/data/repositories/auth";

export const signOut = async () => {
  await endSession(await headers());
};
