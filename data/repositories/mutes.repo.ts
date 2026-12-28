import { db, limiter, transaction } from "@/lib/db";

const MAX_MUTES = 50;
// Of all words together: long phrases take long to look for.
const MAX_TOTAL = 1_000;

export const listMutes = (userId: string) => db.mutes.list(userId);

const limited = limiter({
  running: 3,
  wait: 10_000, // someone may open many tabs at once
  busy: "lists-loading",
  crowded: "too-many-lists",
  slow: "mutes-too-slow",
});

// The ids of the articles with a muted word, or why they could not be found.
export const findMutedIds = (userId: string) =>
  limited(userId, (tx) => tx.mutes.mutedIds(userId));

// Without a channel, for all feeds. Adding a word twice changes nothing.
export const addMute = (userId: string, word: string, channelId: number | null) =>
  transaction(
    async (
      tx
    ): Promise<"added" | "no-word" | "not-followed" | "too-many" | "too-long"> => {
      // Locked, so that parallel requests cannot exceed the limit. A feed refresh
      // that refers to the user can go on.
      await tx.users.lock(userId);
      const { count, length, empty, followed } = await tx.mutes.check(
        userId,
        word,
        channelId
      );
      if (empty) return "no-word";
      if (!followed) return "not-followed";
      if (count >= MAX_MUTES) return "too-many";
      if (length > MAX_TOTAL) return "too-long";

      await tx.mutes.insert(userId, word, channelId);
      return "added";
    }
  );

export const removeMute = (userId: string, id: number) => db.mutes.remove(userId, id);
