import { getRows } from "@/data/context/lists";
import { getMuted } from "@/data/context/mutes";
import { getUserId } from "@/data/context/session";
import { getSettings } from "@/data/context/settings";
import { HOUR } from "@/data/context/visitor";
import { claim } from "@/data/repositories/limits.repo";
import { parseList } from "@/lib/list";
import type { ListPage, MutedError, Result } from "@/lib/types";

// The next page of a list, after the last article shown. The first page comes
// with the list itself.
export const loadMore = async (
  listId: string,
  after: { id: number; sort: number }
): Promise<
  Result<
    Omit<ListPage, "scope">,
    "unauthenticated" | "list-not-found" | "too-many-pages" | MutedError
  >
> => {
  const userId = await getUserId();
  if (!userId) return { error: "unauthenticated" };

  const list = parseList(listId);
  if (!list) return { error: "list-not-found" };
  // Reads only, but a lot.
  if (!(await claim(`more:${userId}`, 600, HOUR))) return { error: "too-many-pages" };

  const mutedIds = await getMuted(userId);
  if (typeof mutedIds === "string") return { error: mutedIds };
  const { unreadOnly } = await getSettings(userId);
  return { data: await getRows(userId, list, unreadOnly, mutedIds, after) };
};
