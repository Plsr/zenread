import "server-only";
import { cache } from "react";
import { UserError } from "@/lib/errors";
import { signedIn } from "./auth";
import { limiter, lockUser, sql, transaction, only } from "./db";

type Mute = {
  id: number;
  word: string;
  channel_id: number | null; // null: for all feeds
};

const MAX_MUTES = 50;
// Of all words together: long phrases take long to look for.
const MAX_TOTAL = 1_000;

export const getMutes = cache((userId: string) =>
  sql<Mute>`
    SELECT id, word, channel_id FROM mutes WHERE user_id = ${userId} ORDER BY lower(word), id`
);

export const getMyMutes = signedIn(getMutes);

const limited = limiter({
  running: 3,
  wait: 10_000, // someone may open many tabs at once
  busy: "Several of your lists are loading at once. Try again in a moment.",
  crowded: "Many people are loading their lists. Try again in a moment.",
  slow: "Looking for your muted words took too long. Try again, or remove some of them in your account.",
});

// The ids of the articles with a muted word, once per request. Throws a BusyError
// if that takes too long: show it instead of a list with the wrong articles.
export const getMutedIds = cache(async (userId: string) => {
  if ((await getMutes(userId)).length === 0) return [];
  const rows = await limited(
    userId,
    (sql) => sql<{ ids: number[] }>`
      SELECT coalesce(array_agg(id), '{}') AS ids FROM muted_ids(${userId}) AS id`
  );
  return only(rows).ids;
});

// Without a channel, for all feeds. Adding a word twice changes nothing.
export const addMute = signedIn((userId: string, text: string, channelId: number | null) => {
  // Postgres refuses control characters and halves of characters.
  const word = text.toWellFormed().normalize("NFC").replace(/[\s\p{Cc}]+/gu, " ").trim();
  if (word.length > 100) throw new UserError("Enter at most 100 characters");

  return transaction(async (sql) => {
    await lockUser(sql, userId);
    const { count, length, empty, followed } = only(await sql<{
      count: number;
      length: number; // of all words together, with this one
      empty: boolean; // there is nothing in it to look for
      followed: boolean;
    }>`
      SELECT count(*)::int AS count,
        (coalesce(sum(length(word)), 0) + length(${word}))::int AS length,
        numnode(phraseto_tsquery('simple', words(${word}))) = 0 AS empty,
        ${channelId}::int IS NULL OR EXISTS (
          SELECT 1 FROM channels WHERE id = ${channelId} AND user_id = ${userId}
        ) AS followed
      FROM mutes WHERE user_id = ${userId}`);
    if (empty) throw new UserError("Enter a word with letters or digits");
    if (!followed) throw new UserError("You no longer follow this feed");
    if (count >= MAX_MUTES) {
      throw new UserError("You can mute at most 50 words. Remove one first");
    }
    if (length > MAX_TOTAL) {
      throw new UserError("Your muted words can have 1000 characters together. Remove one first");
    }
    await sql`
      INSERT INTO mutes (user_id, word, channel_id) VALUES (${userId}, ${word}, ${channelId})
      ON CONFLICT DO NOTHING`;
  });
});

export const removeMute = signedIn((userId: string, id: number) =>
  sql`DELETE FROM mutes WHERE id = ${id} AND user_id = ${userId}`
);
