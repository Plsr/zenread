import { getUserId } from "@/data/context/session";
import type { Result } from "@/lib/types";

// The page next to a list without an open article, which shows no data.
export const getListPage = async (): Promise<Result<null, "unauthenticated">> =>
  (await getUserId()) ? { data: null } : { error: "unauthenticated" };
