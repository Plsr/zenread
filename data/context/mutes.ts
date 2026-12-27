import { cache } from "react";
import { findMutedIds, listMutes } from "@/data/repositories/mutes.repo";
import type { MutedError } from "@/lib/types";

// Once per request, though the sidebar and the list both ask.
export const getMutes = cache(listMutes);

// The ids of the articles with a muted word. If they could not be found, show
// the error instead of a list with the wrong articles.
export const getMuted = cache(
  async (userId: string): Promise<number[] | MutedError> =>
    (await getMutes(userId)).length === 0 ? [] : findMutedIds(userId)
);
