import { getListName } from "@/data/context/lists";
import { getUserId } from "@/data/context/session";
import type { Result } from "@/lib/types";

// The page next to a list without an open article, which needs only a title.
export const getListPage = async (
  listId: string
): Promise<Result<{ listName: string }, "unauthenticated" | "list-not-found">> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  const listName = await getListName(userId, listId);
  return listName === undefined ? { error: "list-not-found" } : { data: { listName } };
};
