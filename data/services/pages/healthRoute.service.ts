import { isBeating } from "@/data/repositories/heartbeat.repo";
import { isDatabaseFull } from "@/data/repositories/storage.repo";
import type { Result } from "@/lib/types";

type Problem = "feeds-not-refreshed" | "database-full" | "database-unavailable";

const check = async (): Promise<Result<null, Problem>> => {
  if (!(await isBeating())) return { error: "feeds-not-refreshed" };
  if (await isDatabaseFull()) return { error: "database-full" };
  return { data: null };
};

export const getHealthRoute = async (): Promise<Result<null, Problem>> => {
  try {
    return await Promise.race([
      check(),
      // A database that hangs gives no error.
      new Promise<never>((_, reject) =>
        setTimeout(reject, 5000, new Error("No answer from the database"))
      ),
    ]);
  } catch (error) {
    console.error("Health check failed", error);
    return { error: "database-unavailable" };
  }
};
